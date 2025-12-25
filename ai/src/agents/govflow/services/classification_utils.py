"""
Optimisation: Classification avec échantillonnage pour fichiers structurés
Au lieu d'envoyer tout le fichier au LLM pour la classification,
on envoie seulement le header + quelques lignes pour les fichiers Excel/CSV.
"""
import pandas as pd
from typing import Optional


def get_sampled_content_for_classification(file_path: str, raw_text: str, max_rows: int = 5) -> str:
    """
    OPTIMISATION: Pour les fichiers Excel/CSV, extrait seulement le header + quelques lignes
    pour la classification au lieu d'envoyer tout le fichier.
    
    Args:
        file_path: Chemin du fichier
        raw_text: Contenu brut complet du fichier
        max_rows: Nombre maximum de lignes à inclure (défaut: 5)
    
    Returns:
        str: Contenu échantillonné (header + max_rows lignes) ou raw_text complet si non-structuré
    """
    # Vérifier si c'est un fichier structuré (Excel ou CSV)
    if not file_path.lower().endswith(('.xlsx', '.xls', '.csv')):
        # Pour les PDF et autres: envoyer tout le contenu
        return raw_text
    
    try:
        # Lire le fichier structuré
        if file_path.lower().endswith('.csv'):
            df = pd.read_csv(file_path, nrows=max_rows)
        else:  # Excel
            df = pd.read_excel(file_path, nrows=max_rows)
        
        if df.empty:
            return raw_text
        
        # Convertir en texte CSV (header + échantillon)
        sampled_text = df.to_csv(index=False)
        
        print(f"[CLASSIFICATION OPTIMIZATION] Envoi au LLM: {len(df) + 1} lignes au lieu de tout le fichier")
        
        return sampled_text
        
    except Exception as e:
        # Si erreur de lecture, fallback sur raw_text complet
        print(f"[WARNING] Impossible d'échantillonner {file_path}: {e}")
        return raw_text


def should_optimize_classification(file_path: str) -> bool:
    """
    Détermine si on doit optimiser la classification pour ce fichier.
    
    Args:
        file_path: Chemin du fichier
    
    Returns:
        bool: True si le fichier est Excel/CSV (optimisation possible)
    """
    return file_path.lower().endswith(('.xlsx', '.xls', '.csv'))
