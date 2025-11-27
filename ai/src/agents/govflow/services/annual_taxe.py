import os
import re
from datetime import datetime
from .extraction_service import ExtractionService  # Assurez-vous que ce service fonctionne correctement

class AnnualTaxCalculator:

    def __init__(self):
        self.service = ExtractionService()

    def analyze_folder(self, folder_path: str):
        results = {}  
        for filename in os.listdir(folder_path):
            file_path = os.path.join(folder_path, filename)

            # Ignorer les dossiers
            if not os.path.isfile(file_path):
                continue

            # Vérifier extension PDF
            if not filename.lower().endswith(".pdf"):
                print(f"Ignoré (pas un PDF) : {filename}")
                continue

            print(f"Lecture : {filename}")

            # Extraire le texte
            try:
                text = self.service.extract_text(file_path)
            except Exception as e:
                print(f"Erreur extraction fichier {filename}: {e}")
                continue

            # =============== SOCIETE ===============
            company_match = re.search(r"Soci[eé]t[eé]\s+([A-Za-z0-9 \-]+)", text)
            company = company_match.group(1).strip() if company_match else "INCONNUE"

            # =============== DATE FACTURE ===============
            date_match = re.search(r"Date\s*:\s*(\d{2}/\d{2}/\d{4})", text)
            if not date_match:
                print(f"Date introuvable dans {filename}")
                continue

            date_str = date_match.group(1)
            date_obj = datetime.strptime(date_str, "%d/%m/%Y")
            year = f"{date_obj.year}"

            # =============== TVA ===============
            tva_match = re.search(r"TVA\s*\d+%\s*([\d.,]+)", text)
            if not tva_match:
                print(f"TVA introuvable dans {filename}")
                continue

            tva_value = float(tva_match.group(1).replace(",", "."))
            print(f"TVA trouvée dans {filename} : {tva_value:.2f}")  # Affiche la TVA trouvée

            # =============== AGRÉGATION PAR ANNÉE ===============
            if company not in results:
                results[company] = {}
            if year not in results[company]:
                results[company][year] = 0.0

            results[company][year] += tva_value

        return results


def main():
    folder = input("Entrez le chemin du dossier contenant les factures PDF : ").strip()

    analyzer = AnnualTaxCalculator()
    results = analyzer.analyze_folder(folder)

    print("\n===== SOMME TVA ANNUELLE PAR SOCIÉTÉ =====\n")
    for company, years in results.items():
        print(f"▶ {company}")
        for year, tva_sum in years.items():
            print(f"   {year} : {tva_sum:.2f}")
        print("")


if __name__ == "__main__":
    main()
