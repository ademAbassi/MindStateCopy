"""
Génère 2000 cas de test pour benchmarker les méthodes de matching
Catégories: exact, near (proche), far (distant), no_match
Langues: français, anglais, arabe, mixte
"""

import json
import random
import re

def load_company_db(filename="company_database_1000_real.json"):
    """Charge la BD de sociétés."""
    with open(filename, 'r', encoding='utf-8') as f:
        return json.load(f)

def introduce_typo(text, num_typos=1):
    """Introduit des fautes de frappe aléatoires."""
    chars = list(text)
    for _ in range(num_typos):
        if len(chars) > 3:
            pos = random.randint(1, len(chars) - 2)
            # Types de fautes
            typo_type = random.choice(['swap', 'duplicate', 'delete', 'replace'])
            
            if typo_type == 'swap' and pos < len(chars) - 1:
                chars[pos], chars[pos + 1] = chars[pos + 1], chars[pos]
            elif typo_type == 'duplicate':
                chars.insert(pos, chars[pos])
            elif typo_type == 'delete':
                chars.pop(pos)
            elif typo_type == 'replace':
                # Remplacements communs
                replacements = {
                    'a': 'e', 'e': 'a', 'i': 'y', 'o': 'u',
                    'c': 'k', 'k': 'c', 's': 'z', 'n': 'm',
                    'q': 'g', 'p': 'b'
                }
                char = chars[pos].lower()
                if char in replacements:
                    chars[pos] = replacements[char]
    
    return ''.join(chars)

def remove_accents_variation(text):
    """Retire/modifie les accents."""
    variations = {
        'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',
        'à': 'a', 'â': 'a', 'ä': 'a',
        'ô': 'o', 'ö': 'o',
        'î': 'i', 'ï': 'i',
        'ù': 'u', 'û': 'u', 'ü': 'u',
        'ç': 'c'
    }
    for acc, norm in variations.items():
        text = text.replace(acc, norm)
    return text

def add_variations(company_name):
    """Ajoute des variations communes."""
    variations = []
    
    # Variation 1: Avec/sans espaces → underscores
    variations.append(company_name.replace(' ', '_'))
    
    # Variation 2: Sans accents
    variations.append(remove_accents_variation(company_name))
    
    # Variation 3: MAJUSCULES
    variations.append(company_name.upper())
    
    # Variation 4: minuscules
    variations.append(company_name.lower())
    
    # Variation 5: Avec tirets
    variations.append(company_name.replace(' ', '-'))
    
    return variations

def generate_test_cases():
    """Génère 2000 cas de test."""
    print("\n Génération des cas de test...")
    
    company_db = load_company_db()
    
    # Séparer par langue
    companies_fr = [(n, iu) for n, iu in company_db.items() if not any(ord(c) > 127 for c in n) and not any(c.isascii() and c.isupper() for c in n if c.isalpha())]
    companies_en = [(n, iu) for n, iu in company_db.items() if all(ord(c) < 128 for c in n)]
    companies_ar = [(n, iu) for n, iu in company_db.items() if any('\u0600' <= c <= '\u06FF' for c in n)]
    
    # Réorganiser
    all_items = list(company_db.items())
    random.shuffle(all_items)
    
    test_cases = {
        "french": [],
        "english": [],
        "arabic": [],
        "mixed": []
    }
    
    # Générer 520 tests par langue (total: 2080)
    for lang in ["french", "english", "arabic", "mixed"]:
        cases = []
        
        # Répartition: 
        # - 166 exact (32%)
        # - 166 near (32%)
        # - 168 far (32%)
        # - 20 no_match (4%)
        
        # === EXACT MATCHES (166) ===
        for i in range(166):
            name, iu = all_items[i % len(all_items)]
            
            # Nom de fichier avec suffixe typique
            suffixes = ["_ACHATS.xlsx", "_VENTES.pdf", "_SALES.csv", "_PURCHASES.xlsx"]
            filename = f"{name}{random.choice(suffixes)}"
            
            cases.append((filename, iu, name, "exact"))
        
        # === NEAR MATCHES (166) ===
        for i in range(166):
            name, iu = all_items[(i + 166) % len(all_items)]
            
            # Variations proches
            variation_type = random.choice(['typo', 'accent', 'case', 'space', 'duplicate_char'])
            
            if variation_type == 'typo':
                # 1 faute de frappe
                modified = introduce_typo(name, num_typos=1)
            elif variation_type == 'accent':
                # Enlever accents
                modified = remove_accents_variation(name)
            elif variation_type == 'case':
                # Changer la casse
                modified = name.upper() if random.random() > 0.5 else name.lower()
            elif variation_type == 'space':
                # Modifier espaces
                modified = name.replace(' ', '_') if ' ' in name else name.replace('_', ' ')
            else:  # duplicate_char
                # Dupliquer un caractère (commun en arabe)
                if len(name) > 3:
                    pos = random.randint(1, len(name) - 2)
                    modified = name[:pos] + name[pos] + name[pos:]
                else:
                    modified = name
            
            suffixes = ["_ACHATS.xlsx", "_VENTES.pdf", "_SALES.csv"]
            filename = f"{modified}{random.choice(suffixes)}"
            
            cases.append((filename, iu, name, "near"))
        
        # === FAR MATCHES (168) ===
        for i in range(168):
            name, iu = all_items[(i + 332) % len(all_items)]
            
            # Variations plus distantes (2-3 fautes, abréviations, etc.)
            variation_type = random.choice(['multiple_typos', 'abbreviation', 'partial', 'extra_words'])
            
            if variation_type == 'multiple_typos':
                # 2-3 fautes de frappe
                modified = introduce_typo(name, num_typos=random.randint(2, 3))
            elif variation_type == 'abbreviation':
                # Abréger (prendre premières lettres des mots)
                words = name.split()
                if len(words) > 1:
                    modified = ''.join([w[0].upper() for w in words if w])
                else:
                    modified = name[:3].upper()
            elif variation_type == 'partial':
                # Partie du nom seulement
                words = name.split()
                if len(words) > 1:
                    modified = random.choice(words)
                else:
                    modified = name[:len(name)//2]
            else:  # extra_words
                # Ajouter des mots
                extras = ["SARL", "Cie", "Ltd", "SA", "Group", "Company", "(2)", "(Copy)"]
                modified = f"{name} {random.choice(extras)}"
            
            suffixes = ["_ACHATS.xlsx", "_VENTES.pdf"]
            filename = f"{modified}{random.choice(suffixes)}"
            
            cases.append((filename, iu, name, "far"))
        
        # === NO MATCH (20) ===
        fake_companies = [
            "Société Inexistante", "Unknown Company", "شركة غير موجودة",
            "FakeCorpTN", "Invalid Inc", "NotRealLtd", "XYZ Corporation",
            "Entreprise Fictive", "Imaginary Business", "مؤسسة وهمية"
        ]
        
        for i in range(20):
            fake_name = random.choice(fake_companies) + f"_{i}"
            filename = f"{fake_name}_ACHATS.xlsx"
            
            cases.append((filename, None, None, "no_match"))
        
        test_cases[lang] = cases
        print(f"    {lang}: {len(cases)} tests générés")
    
    return test_cases

def save_test_cases(test_cases, filename="test_cases_2000_real.json"):
    """Sauvegarde les cas de test."""
    with open(filename, 'w', encoding='utf-8') as f:
        json.dump(test_cases, f, ensure_ascii=False, indent=2)
    print(f"    Sauvegardé dans {filename}")

if __name__ == "__main__":
    
    print(" GÉNÉRATION CAS DE TEST - 2000 TESTS")
   
    
    test_cases = generate_test_cases()
    save_test_cases(test_cases)
    
    total = sum(len(cases) for cases in test_cases.values())
    
    
    print(f" {total} CAS DE TEST GÉNÉRÉS")
    
    
    # Statistiques
    print(" Répartition par difficulté:")
    for lang, cases in test_cases.items():
        by_difficulty = {}
        for _, _, _, diff in cases:
            by_difficulty[diff] = by_difficulty.get(diff, 0) + 1
        
        print(f"\n   {lang.upper()}:")
        for diff, count in sorted(by_difficulty.items()):
            print(f"      {diff:<12}: {count:>3} tests")
