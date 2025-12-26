"""
Helper function to restore VENTES file from database when MinIO link is missing.
This is a fallback for documents processed before the MinIO link fix.
"""

from typing import Optional
import pandas as pd
from ai.src.data.db import get_db
from ai.src.agents.govflow.db.models import FiscalVente


def load_ventes_from_db(document_id: int) -> Optional[pd.DataFrame]:
    """
    Charge les ventes normalisées depuis la base de données pour un document donné.
    
    Args:
        document_id: ID du document à récupérer
        
    Returns:
        DataFrame avec les colonnes: facture, date, client, iu, ht, tva, ttc, year_month
        ou None si aucune donnée trouvée
    """
    with next(get_db()) as db:
        ventes = db.query(FiscalVente).filter(
            FiscalVente.document_id == document_id
        ).all()
        
        if not ventes:
            return None
        
        # Convertir en liste de dictionnaires
        records = []
        for v in ventes:
            records.append({
                "facture": v.facture,
                "date": v.date,
                "client": v.client,
                "iu": v.iu,
                "ht": float(v.ht) if v.ht else 0.0,
                "tva": float(v.tva) if v.tva else 0.0,
                "ttc": float(v.ttc) if v.ttc else 0.0,
                "year_month": v.year_month
            })
        
        # Créer DataFrame
        df = pd.DataFrame(records)
        
        # Assurer que les colonnes sont dans le bon ordre
        columns_order = ["facture", "date", "client", "iu", "ht", "tva", "ttc", "year_month"]
        existing_cols = [col for col in columns_order if col in df.columns]
        df = df[existing_cols]
        
        return df


def recreate_ventes_file_from_db(document_id: int, output_path: str) -> bool:
    """
    Recrée un fichier Excel VENTES depuis les données en base de données.
    
    Args:
        document_id: ID du document
        output_path: Chemin où sauvegarder le fichier Excel
        
    Returns:
        True si le fichier a été créé avec succès, False sinon
    """
    df = load_ventes_from_db(document_id)
    
    if df is None or df.empty:
        return False
    
    try:
        # Créer le fichier Excel
        df.to_excel(output_path, index=False)
        return True
    except Exception as e:
        print(f"[ERROR] Failed to create Excel file: {e}")
        return False
