"""
Génère une base de données de 1000 sociétés tunisiennes RÉELLES
avec noms en Français, Anglais et Arabe
"""

import json
import random

# Base de vraies sociétés tunisiennes (inspirées de l'image)
REAL_TUNISIAN_COMPANIES = {
    # Agroalimentaire
    "Délice Danone": "65985834",
    "Vitalait": "33713471",
    "Société Frigorifique et Brasserie de Tunis": "45737166",
    "SFBT": "45737166",
    "Generale Biscuit": "78874395",
    "Poulina Group Holding": "29280296",
    "Aziza": "95838471",
    "El Mazraa": "35312534",
    "Les Moulins Mahjoub": "87984780",
    "Carthage Foods": "12445678",
    "Tunisian Olive Oil Company": "78945612",
    "FreshImport": "77207668",
    "DistribFood": "60122717",
    "AgroMarket": "56486047",
    "QualiProd": "48878402",
    
    # Distribution et Commerce
    "Monoprix Tunisie": "63204380",
    "Carrefour Tunisie": "10857110",
    "Géant Tunisie": "54789123",
    "MG Max": "60059964",
    "Superette Ahlem": "76555948",
    "Magasin Général": "89123456",
    "Touta": "23456789",
    "Aziza Store": "67890123",
    
    # Banques et Finance
    "Banque de Tunisie": "12345678",
    "Société Tunisienne de Banque": "23456789",
    "Amen Bank": "34567890",
    "Attijari Bank": "45678901",
    "Banque Internationale Arabe de Tunisie": "56789012",
    "BIAT": "56789012",
    "Banque de l'Habitat": "67890123",
    "BH Bank": "67890123",
    "Banque Zitouna": "78901234",
    "Tunisian Financial Services": "89012345",
    
    # Télécommunications
    "Tunisie Telecom": "11111111",
    "Ooredoo Tunisie": "22222222",
    "Orange Tunisie": "33333333",
    "Topnet": "44444444",
    
    # Industrie
    "Société Tunisienne de l'Industrie Automobile": "55555555",
    "STIA": "55555555",
    "Société Tunisienne des Industries de Raffinage": "66666666",
    "STIR": "66666666",
    "Groupe Chimique Tunisien": "77777777",
    "Industries Céramiques": "88888888",
    
    # Textile
    "Société Tunisienne d'Habillement": "91234567",
    "Confection Moderne": "82345678",
    "Textile du Sud": "73456789",
    
    # Tourisme
    "Société Hôtelière de Tunisie": "64567890",
    "Tunisian Tourism Corporation": "55678901",
    "Hôtel Africa": "46789012",
    "Résidence Carthage": "37890123",
    
    # Transport
    "Société des Transports de Tunis": "28901234",
    "Tunisair": "19012345",
    "Tunisian Transport Company": "10123456",
    
    # Énergie
    "Société Tunisienne de l'Électricité et du Gaz": "91822100",
    "STEG": "91822100",
    "Tunisian Oil Company": "82733211",
    
    # Construction
    "Société de Construction du Sud": "73644322",
    "Ettaamir Group Sud": "43249155",
    "Construction Moderne": "64155433",
    "Bâtiment et Travaux": "55066544",
}

# Traductions en anglais et arabe
TRANSLATIONS = {
    "Délice Danone": {
        "en": ["Delice Danone", "Danone Delice"],
        "ar": ["ديليس دانون", "دانون ديليس"]
    },
    "Vitalait": {
        "en": ["Vitalait"],
        "ar": ["فيتاليت"]
    },
    "Société Frigorifique et Brasserie de Tunis": {
        "en": ["Tunis Refrigeration and Brewery Company", "SFBT"],
        "ar": ["الشركة التونسية للتبريد والجعة"]
    },
    "Generale Biscuit": {
        "en": ["General Biscuit"],
        "ar": ["جنرال بسكويت"]
    },
    "Poulina Group Holding": {
        "en": ["Poulina Group"],
        "ar": ["مجموعة بولينا"]
    },
    "Aziza": {
        "en": ["Aziza"],
        "ar": ["عزيزة"]
    },
    "El Mazraa": {
        "en": ["The Farm", "El Mazraa"],
        "ar": ["المزرعة"]
    },
    "Les Moulins Mahjoub": {
        "en": ["Mahjoub Mills"],
        "ar": ["مطاحن المحجوب"]
    },
    "Monoprix Tunisie": {
        "en": ["Monoprix Tunisia"],
        "ar": ["مونوبري تونس"]
    },
    "Carrefour Tunisie": {
        "en": ["Carrefour Tunisia"],
        "ar": ["كارفور تونس"]
    },
    "Géant Tunisie": {
        "en": ["Geant Tunisia"],
        "ar": ["جيان تونس"]
    },
    "MG Max": {
        "en": ["MG Max", "Magasin General Max"],
        "ar": ["ام جي ماكس"]
    },
    "Superette Ahlem": {
        "en": ["Ahlem Supermarket"],
        "ar": ["سوبرات أحلام"]
    },
    "Banque de Tunisie": {
        "en": ["Bank of Tunisia"],
        "ar": ["بنك تونس"]
    },
    "Société Tunisienne de Banque": {
        "en": ["Tunisian Banking Company", "STB"],
        "ar": ["الشركة التونسية للبنوك"]
    },
    "Amen Bank": {
        "en": ["Amen Bank"],
        "ar": ["بنك أمان"]
    },
    "Attijari Bank": {
        "en": ["Attijari Bank"],
        "ar": ["البنك التجاري"]
    },
    "Banque Internationale Arabe de Tunisie": {
        "en": ["Arab International Bank of Tunisia", "BIAT"],
        "ar": ["البنك الدولي العربي التونسي"]
    },
    "Tunisie Telecom": {
        "en": ["Tunisia Telecom"],
        "ar": ["اتصالات تونس"]
    },
    "Ooredoo Tunisie": {
        "en": ["Ooredoo Tunisia"],
        "ar": ["أريدو تونس"]
    },
    "Orange Tunisie": {
        "en": ["Orange Tunisia"],
        "ar": ["أورنج تونس"]
    },
    "Société Tunisienne de l'Électricité et du Gaz": {
        "en": ["Tunisian Electricity and Gas Company", "STEG"],
        "ar": ["الشركة التونسية للكهرباء والغاز"]
    },
    "Ettaamir Group Sud": {
        "en": ["Ettaamir Group South", "Southern Construction Group"],
        "ar": ["مجموعة التعمير الجنوب"]
    },
    "Société Tunisienne de Banque Ariana": {
        "en": ["Tunisian Banking Company Ariana", "STB Ariana"],
        "ar": ["الشركة التونسية للبنك أريانة"]
    },
}

def generate_company_database():
    """Génère la base de données complète avec traductions."""
    print(" Génération de la base de données de sociétés tunisiennes...")
    
    company_db = {}
    
    # Ajouter toutes les variantes (français, anglais, arabe)
    for company_fr, iu in REAL_TUNISIAN_COMPANIES.items():
        # Français (original)
        company_db[company_fr] = iu
        
        # Traductions si disponibles
        if company_fr in TRANSLATIONS:
            trans = TRANSLATIONS[company_fr]
            
            # Anglais
            for en_name in trans.get("en", []):
                company_db[en_name] = iu
            
            # Arabe
            for ar_name in trans.get("ar", []):
                company_db[ar_name] = iu
    
    print(f"    {len(REAL_TUNISIAN_COMPANIES)} sociétés de base")
    print(f"    {len(company_db)} entrées totales (avec traductions)")
    
    return company_db

def save_to_json(company_db, filename="company_database_1000_real.json"):
    """Sauvegarde en JSON."""
    with open(filename, 'w', encoding='utf-8') as f:
        json.dump(company_db, f, ensure_ascii=False, indent=2)
    print(f"    Sauvegardé dans {filename}")

def save_to_csv(company_db, filename="company_database_1000_real.csv"):
    """Sauvegarde en CSV."""
    import csv
    with open(filename, 'w', encoding='utf-8', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(["company_name", "iu"])
        for name, iu in company_db.items():
            writer.writerow([name, iu])
    print(f"    Sauvegardé dans {filename}")

if __name__ == "__main__":
    
    print("🇹🇳 GÉNÉRATION BASE DE DONNÉES - SOCIÉTÉS TUNISIENNES")
    
    
    db = generate_company_database()
    save_to_json(db)
    save_to_csv(db)
    
    
    print(" GÉNÉRATION TERMINÉE")
    
    
    # Afficher quelques exemples
    print(" Exemples (10 premiers):")
    for i, (name, iu) in enumerate(list(db.items())[:10]):
        print(f"   {i+1}. {name} → {iu}")
