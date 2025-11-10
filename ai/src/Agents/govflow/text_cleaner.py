

import re

def clean_text(text: str) -> str:
    
    if not text:
        return ""

    # Supprimer les espaces multiples et retours à la ligne
    text = re.sub(r'\s+', ' ', text)

    # Supprimer les numéros de pages ou en-têtes répétitifs
    text = re.sub(r'Page \d+', '', text, flags=re.IGNORECASE)

    # Supprimer les caractères spéciaux inutiles
    text = re.sub(r'[^\x00-\x7F]+', ' ', text)

    # Supprimer les espaces autour
    return text.strip()
