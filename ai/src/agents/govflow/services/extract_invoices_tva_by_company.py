import os
import re
from datetime import datetime
from .extraction_service import ExtractionService

import os
import re
from datetime import datetime
from .extraction_service import ExtractionService


class InvoiceAnalyzer:

    def __init__(self):
        self.service = ExtractionService()

    def analyze_folder(self, folder_path: str):
        results = {}  # {company: {YYYY-MM: TVA_sum}}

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
            if company_match:
                company = company_match.group(1).strip()
            else:
                company = "INCONNUE"

            # =============== DATE FACTURE ===============
            date_match = re.search(r"Date\s*:\s*(\d{2}/\d{2}/\d{4})", text)
            if not date_match:
                print(f"Date introuvable dans {filename}")
                continue

            date_str = date_match.group(1)
            date_obj = datetime.strptime(date_str, "%d/%m/%Y")
            year_month = f"{date_obj.year}-{date_obj.month:02d}"

            # =============== TVA ===============
            tva_match = re.search(r"TVA\s*\d+%\s*([\d.,]+)", text)
            if not tva_match:
                print(f"TVA introuvable dans {filename}")
                continue

            tva_value = float(tva_match.group(1).replace(",", "."))
            

            # =============== AGRÉGATION ===============
            if company not in results:
                results[company] = {}
            if year_month not in results[company]:
                results[company][year_month] = 0.0

            results[company][year_month] += tva_value
            print("results", results)

        return results



def main():
    folder = input("Entrez le chemin du dossier contenant les factures PDF : ").strip()

    analyzer = InvoiceAnalyzer()
    results = analyzer.analyze_folder(folder)

    print("\n===== SOMME TVA PAR SOCIÉTÉ ET PAR MOIS =====\n")
    for company, months in results.items():
        print(f" {company}")
        for month, tva in months.items():
            print(f" {month} : {tva:.2f}")
        print("")

if __name__ == "__main__":
    main()


# class InvoiceAnalyzer:
#         def __init__(self):
#             self.service = ExtractionService()
#         def extract_invoices_tva_by_company_and_month(folder_path: str):
#             service = ExtractionService()

#             results = {}  

#             for filename in os.listdir(folder_path):
#                 file_path = os.path.join(folder_path, filename)
#                 print("file_path", file_path)
#                 # Ignorer les dossiers
#                 if not os.path.isfile(file_path):
#                     continue
                
#                 # Extraire texte fichier
#                 try:
#                     text = service.extract_text(file_path)
#                 except Exception as e:
#                     print(f"Erreur extraction fichier {filename}: {e}")
#                     continue

#                 # ---------- 1. EXTRAIRE LA SOCIÉTÉ ----------
#                 company_match = re.search(r"Soci[eé]t[eé]\s+([A-Za-z0-9 ]+)", text)
#                 if company_match:
#                     company = company_match.group(1).strip()
#                 else:
#                     company = "INCONNUE"

#                 # ---------- 2. EXTRAIRE LA DATE ----------
#                 date_match = re.search(r"Date\s*:\s*(\d{2}/\d{2}/\d{4})", text)
#                 if not date_match:
#                     print(f"Date introuvable dans {filename}")
#                     continue
                
#                 date_str = date_match.group(1)
#                 date_obj = datetime.strptime(date_str, "%d/%m/%Y")
#                 year_month = f"{date_obj.year}-{date_obj.month:02d}"

#                 # ---------- 3. EXTRAIRE LE MONTANT TVA ----------
#                 tva_match = re.search(r"TVA\s*\d+%\s*([\d.,]+)", text)
#                 if not tva_match:
#                     print(f"TVA introuvable dans {filename}")
#                     continue
                
#                 tva_str = tva_match.group(1).replace(",", ".")
#                 tva_value = float(tva_str)

#                 # ---------- 4. AJOUTER AU DICTIONNAIRE ----------
#                 if company not in results:
#                     results[company] = {}

#                 if year_month not in results[company]:
#                     results[company][year_month] = 0.0

#                 results[company][year_month] += tva_value

#             return results
        


# def main():
#     folder = input("Entrez le chemin du dossier contenant les factures : ").strip()

#     analyzer = InvoiceAnalyzer()
#     results = analyzer.extract_invoices_tva_by_company_and_month(folder)
#     print("results", results)

#     print("\n===== SOMME DES TVA PAR SOCIÉTÉ ET PAR MOIS =====\n")
#     for company, months in results.items():
#         print(f"▶ {company}")
#         for month, tva in months.items():
#             print(f"   {month} : {tva:.2f}")
#         print("")

# if __name__ == "__main__":
#     main()
