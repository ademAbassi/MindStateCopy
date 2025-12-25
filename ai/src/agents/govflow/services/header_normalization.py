"""
Optimisation: Normalisation header-only pour fichiers Excel
Au lieu d'envoyer tout le fichier au LLM, on envoie seulement le header
puis on applique le mapping sur toutes les lignes du fichier original.
"""
import pandas as pd
from typing import Tuple, Dict, Any
from ai.src.agents.govflow.prompts import Prompt
from ai.src.agents.govflow.services.llm_service import llm_service


def normalize_header_only(file_path: str, table_text: str) -> Tuple[str, pd.DataFrame]:
    """
    Normalise SEULEMENT le header (noms de colonnes) via LLM,
    puis applique le mapping sur toutes les lignes du fichier original.
    
    Args:
        file_path: Chemin du fichier Excel original
        table_text: Contenu brut du fichier (utilisé pour la classification)
    
    Returns:
        (file_type, df_normalized): Type détecté et DataFrame normalisé complet
    """
    # 1. Vérifier que c'est un fichier Excel
    if not file_path.lower().endswith(('.xlsx', '.xls')):
        # Si ce n'est pas Excel, utiliser la méthode classique
        return _fallback_full_normalization(table_text)
    
    # 2. Lire le fichier Excel
    try:
        df_original = pd.read_excel(file_path)
    except Exception as e:
        print(f"[ERROR] Impossible de lire {file_path}: {e}")
        return _fallback_full_normalization(table_text)
    
    if df_original.empty:
        return "none", pd.DataFrame()
    
    # 3. Extraire SEULEMENT le header + 2-3 lignes d'exemple
    header = df_original.columns.tolist()
    sample_rows = df_original.head(3).values.tolist()
    
    # 4. Créer un CSV sample pour le LLM (header + quelques exemples)
    sample_csv_lines = [",".join(str(col) for col in header)]
    for row in sample_rows:
        sample_csv_lines.append(",".join(str(val) for val in row))
    
    sample_text = "\n".join(sample_csv_lines)
    
    print(f"[OPTIMIZATION] Envoi au LLM: {len(sample_csv_lines)} lignes au lieu de {len(df_original) + 1}")
    
    # 5. Appeler le LLM avec SEULEMENT le sample
    prompt = Prompt.normalize_tax_table_header_only(sample_text)
    resp = llm_service.call_llm_json(prompt)
    
    file_type = (resp or {}).get("file_type", "none")
    column_mapping = (resp or {}).get("column_mapping", {})
    
    if not column_mapping or file_type == "none":
        print("[WARNING] LLM n'a pas retourné de mapping, fallback")
        return "none", pd.DataFrame()
    
    # 6. Appliquer le mapping sur TOUTES les lignes du fichier original
    df_normalized = _apply_column_mapping(df_original, column_mapping, file_type)
    
    print(f"[SUCCESS] Normalisé {len(df_normalized)} lignes avec mapping LLM")
    
    return file_type, df_normalized


def _apply_column_mapping(df: pd.DataFrame, column_mapping: Dict[str, str], file_type: str) -> pd.DataFrame:
    """
    CRITIQUE: Applique le mapping ET fait TOUTE la normalisation des données
    comme le faisait normalize_tax_table_full.
    
    Args:
        df: DataFrame original avec anciennes colonnes
        column_mapping: Dict {ancien_nom: nouveau_nom}
        file_type: Type détecté ("achats", "ventes", etc.)
    
    Returns:
        DataFrame avec colonnes renommées ET données normalisées
    """
    import re
    from datetime import datetime
    
    # 1. Renommer les colonnes selon le mapping
    df_renamed = df.rename(columns=column_mapping).copy()
    
    # 2. Schémas attendus par type
    expected_schemas = {
        "achats": ["mois", "facture", "date", "fournisseur", "iu", "ht", "tva", "ttc", "mode", "year_month"],
        "ventes": ["mois", "facture", "date", "client", "iu", "ht", "tva", "ttc", "year_month"],
    }
    
    expected_cols = expected_schemas.get(file_type, [])
    
    # 3. Ajouter les colonnes manquantes avec valeurs par défaut
    for col in expected_cols:
        if col not in df_renamed.columns:
            if col in ["ht", "tva", "ttc"]:
                df_renamed[col] = 0.0
            else:
                df_renamed[col] = ""
    
    # 4. NORMALISATION DES DONNÉES (comme le fait le LLM)
    
    # 4a. Normaliser les dates → ISO format "YYYY-MM-DD"
    if "date" in df_renamed.columns:
        df_renamed["date"] = pd.to_datetime(df_renamed["date"], errors="coerce")
        # Stocker en string ISO
        df_renamed["date"] = df_renamed["date"].apply(
            lambda x: x.strftime("%Y-%m-%d") if pd.notnull(x) else ""
        )
    
    # 4b. Dériver year_month à partir de la date
    if "year_month" in expected_cols:
        if "date" in df_renamed.columns:
            df_renamed["year_month"] = df_renamed["date"].apply(
                lambda x: x[:7] if x and len(x) >= 7 else ""  # "YYYY-MM-DD" → "YYYY-MM"
            )
        else:
            df_renamed["year_month"] = ""
    
    # 4b2. Dériver mois à partir de year_month ou date
    if "mois" in expected_cols:
        if "year_month" in df_renamed.columns and df_renamed["year_month"].notna().any():
            # Extraire le mois de "YYYY-MM"
            df_renamed["mois"] = df_renamed["year_month"].apply(
                lambda x: x.split("-")[1] if x and "-" in x else ""
            )
        elif "date" in df_renamed.columns:
            # Extraire le mois de "YYYY-MM-DD"
            df_renamed["mois"] = df_renamed["date"].apply(
                lambda x: x.split("-")[1] if x and "-" in x else ""
            )
        else:
            df_renamed["mois"] = ""
    
    # 4c. Nettoyer les noms (fournisseur/client) - enlever espaces multiples
    name_cols = ["fournisseur", "client"] if file_type == "ventes" else ["fournisseur"]
    for col in name_cols:
        if col in df_renamed.columns:
            df_renamed[col] = df_renamed[col].astype(str).str.strip()
            df_renamed[col] = df_renamed[col].str.replace(r'\s+', ' ', regex=True)  # Multiples espaces → 1 espace
    
    # 4d. Nettoyer les IU (tax IDs) - garder seulement les chiffres
    if "iu" in df_renamed.columns:
        df_renamed["iu"] = df_renamed["iu"].astype(str).str.replace(r'\D', '', regex=True)  # Garder que digits
    
    # 4e. Convertir les montants en float et arrondir à 2 décimales
    for col in ["ht", "tva", "ttc"]:
        if col in df_renamed.columns:
            df_renamed[col] = pd.to_numeric(df_renamed[col], errors="coerce").fillna(0.0)
            df_renamed[col] = df_renamed[col].round(2)
    
    # 4f. Nettoyer mode de paiement (uppercase)
    if "mode" in df_renamed.columns:
        df_renamed["mode"] = df_renamed["mode"].astype(str).str.strip().str.upper()
    
    # 4g. Nettoyer facture (invoice number) - enlever espaces
    if "facture" in df_renamed.columns:
        df_renamed["facture"] = df_renamed["facture"].astype(str).str.strip()
    
    # 5. Sélectionner seulement les colonnes attendues dans le bon ordre
    df_final = df_renamed[expected_cols].copy()
    
    return df_final


def _fallback_full_normalization(table_text: str) -> Tuple[str, pd.DataFrame]:
    """
    Méthode classique: envoie tout le fichier au LLM.
    Utilisée pour les PDF ou fichiers non-Excel.
    """
    print("[FALLBACK] Utilisation normalisation complète")
    from ai.src.agents.govflow.services.cross_table_service import CrossTableService
    service = CrossTableService()
    return service.llm_detect_and_normalize(table_text)
