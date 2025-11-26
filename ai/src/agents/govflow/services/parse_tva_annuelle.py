import re

from ai.src.agents.govflow.services.extraction_service import ExtractionService

class TVAParserService:
    def __init__(self):
        pass

    def parse_tva_annuelle(self, extracted_text: str):
        lines = extracted_text.split("\n")

        data_rows = []
        number_pattern = r"[\d ]+"

        for line in lines:
            line = line.strip()
            # Match pattern like: 2015 12 500 000 2 375 000 1 980 000 395 000 395 000
            match = re.findall(r"\d{4}\s+[\d\s]+", line)

            if match:
                parts = line.split()
                if len(parts) == 7:
                    annee = parts[0]
                    ht = int(parts[1].replace(" ", ""))
                    tva_collectee = int(parts[2].replace(" ", ""))
                    tva_deductible = int(parts[3].replace(" ", ""))
                    tva_due = int(parts[4].replace(" ", ""))
                    tva_payee = int(parts[5].replace(" ", ""))

                    ecart = tva_due - tva_payee

                    data_rows.append([
                        annee, ht, tva_collectee, tva_deductible,
                        tva_due, tva_payee, ecart
                    ])

        return data_rows
    


    def main():
        service = ExtractionService()

        file_path = input("Entrez le chemin du fichier TVA PDF : ").strip()

        try:
            print("\nExtraction du texte...")
            text = service.extract_text(file_path)

            print("\nAnalyse du tableau TVA...")
            rows = service.parse_tva_annuelle(text)

            output_excel = file_path.replace(".pdf", "_TVA_Annuel.xlsx")

            print("\nGénération du fichier Excel...")
            service.excel.generate_excel(rows, output_excel)

            print("\n=== FICHIER EXCEL GÉNÉRÉ AVEC SUCCÈS ===")
            print(output_excel)
            print("========================================")

        except Exception as e:
            print(f"Erreur : {e}")


    if __name__ == "__main__":
        main()