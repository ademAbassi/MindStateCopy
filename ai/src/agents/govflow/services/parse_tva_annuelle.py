import re
from ai.src.agents.govflow.services.extraction_service import ExtractionService
from ai.src.agents.govflow.services.generate_excel import ExcelService


class TVAParserService:
    def __init__(self):
        self.excel = ExcelService()

    def parse_tva_annuelle(self, extracted_text: str, output_excel_path: str):
        """
        Parse le tableau TVA annuel et exporte directement en Excel.
        """
        lines = extracted_text.split("\n")
        data_rows = []

        for line in lines:
            line = line.strip().replace("|", " ")
            line = re.sub(r"\s+", " ", line)

            parts = line.split()

            if len(parts) >= 6 and parts[0].isdigit() and len(parts[0]) == 4:
                try:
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

                except Exception:
                    continue

        #  Export Excel directement ici
        if data_rows:
            print("\n Génération du fichier Excel TVA...")
            self.excel.generate_excel(
                data_rows,
                output_excel_path,
                columns=[
                    "Année",
                    "Montant HT",
                    "TVA collectée",
                    "TVA déductible",
                    "TVA due",
                    "TVA payée",
                    "Écart"
                ]
            )
            print(" Excel généré :", output_excel_path)
        else:
            print(" Aucune donnée TVA détectée, Excel non généré")

        return data_rows
def main():
    extractor = ExtractionService()
    parser = TVAParserService()

    file_path = input("Entrez le chemin du fichier TVA PDF : ").strip()

    print("\nExtraction du texte...")
    text = extractor.extract_text(file_path)

    output_excel = file_path.replace(".pdf", "_TVA_Annuel.xlsx")

    parser.parse_tva_annuelle(text, output_excel)


if __name__ == "__main__":
    main()
