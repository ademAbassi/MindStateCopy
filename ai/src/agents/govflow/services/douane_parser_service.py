import re
from ai.src.agents.govflow.services.extraction_service import ExtractionService
from ai.src.agents.govflow.services.generate_excel import ExcelService


class DouaneParserService:
    def __init__(self):
        pass


    def parse_douane_table(self, extracted_text: str):
        lines = extracted_text.split("\n")
        data_rows = []

        print("lines", lines)

        for line in lines:
            # original = line
            line = line.strip()

            # Retirer les |
            line = line.replace("|", " ")
            # Remplacer multiples espaces
            line = re.sub(r"\s+", " ", line)

            print("line", line)

            parts = line.split()

            # Ligne valide : 7 champs minimum
            if len(parts) >= 7 and parts[0].isdigit() and len(parts[0]) == 4:
                try:
                    annee = parts[0]
                    produit = parts[1]
                    valeur_caf = int(parts[2])
                    tarif_text = parts[3]
                    tarif = int(tarif_text.replace("%", ""))

                    # valeurs PDF
                    droit_declare = int(parts[4])
                    tva_import_declare = int(parts[5])
                    total_paye = int(parts[6])

                    # recalcul
                    droit_calcule = int(valeur_caf * tarif / 100)
                    tva_import_calc = int((valeur_caf + droit_calcule) * 0.19)
                    total_du = droit_calcule + tva_import_calc
                    ecart = total_du - total_paye

                    data_rows.append([
                        annee,
                        produit,
                        valeur_caf,
                        tarif_text,
                        droit_calcule,
                        tva_import_calc,
                        total_du,
                        total_paye,
                        ecart
                    ])

                except Exception as e:
                    print("Erreur sur la ligne :", original)
                    print("Exception :", e)
                    continue

        print("data_rows", data_rows)
        return data_rows

def main():

    print("=== Extraction Droits de Douane ===")

    file_path = input("Chemin du fichier PDF Douane : ").strip()

    extractor = ExtractionService()
    parser = DouaneParserService()
    excel = ExcelService()

    # Extraction du texte PDF
    try:
        print("\nExtraction texte...")
        extracted_text = extractor.extract_text(file_path)
    except Exception as e:
        print(f"Erreur extraction PDF : {e}")
        return

    # Parsing
    print("\nAnalyse tableau Douane...")
    rows = parser.parse_douane_table(extracted_text)

    if not rows:
        print(" Aucun tableau détecté.")
        return

    print(f"\n {len(rows)} lignes détectées.")

    # Export Excel
    output_excel = file_path.replace(".pdf", "_Douane.xlsx")

    try:
        excel.generate_excel(
            rows,
            output_excel,
            columns=[
                "Année",
                "Produit importé",
                "Valeur CAF",
                "Tarif douanier",
                "Droit de douane",
                "TVA import",
                "Total dû",
                "Total payé",
                "Écart"
            ]
        )

        print(f"\n=== EXCEL GÉNÉRÉ ===")
        print(output_excel)

    except Exception as e:
        print(f"Erreur Excel : {e}")


if __name__ == "__main__":
    main()
