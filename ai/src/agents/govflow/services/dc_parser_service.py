import re
from ai.src.agents.govflow.services.extraction_service import ExtractionService
from  ai.src.agents.govflow.services.generate_excel import ExcelService

class DCParserService:
    def __init__(self):
        pass

    def parse_dc_table(self, extracted_text: str):
        """
        Parse un tableau Droits de Consommation (DC)
        Retourne une liste de lignes exploitables.
        """

        lines = extracted_text.split("\n")
        data_rows = []

        for line in lines:
            line = line.strip()

            # Retirer les |
            line = line.replace("|", " ")
            # Remplacer multiples espaces
            line = re.sub(r"\s+", " ", line)

            print("line", line)

            parts = line.split()

            # Attend un format : 
            # Année Produit Quantité Base Taux DC_Calculé DC_Déclaré
            
            if len(parts) >= 7 and parts[0].isdigit() and len(parts[0]) == 4:

                try:
                    annee = parts[0]
                    produit = parts[1]
                    quantite = int(parts[2])
                    base_ht = int(parts[3])
                    taux_dc = parts[4]
                    dc_calc = int(parts[5])
                    dc_decl = int(parts[6])

                    ecart = dc_calc - dc_decl

                    data_rows.append([
                        annee,
                        produit,
                        quantite,
                        base_ht,
                        taux_dc,
                        dc_calc,
                        dc_decl,
                        ecart
                    ])
                except:
                    continue

        return data_rows





def main():
    print("=== Extraction Tableau Droits de Consommation (DC) ===")

    file_path = input("Chemin du fichier PDF DC : ").strip()

    extractor = ExtractionService()
    parser = DCParserService()
    excel = ExcelService()

    # 1. Extraction du texte
    try:
        print("\nExtraction du texte depuis PDF...")
        extracted_text = extractor.extract_text(file_path)
    except Exception as e:
        print(f"Erreur : {e}")
        return

    # 2. Parsing du tableau DC
    print("\nAnalyse du tableau DC...")
    rows = parser.parse_dc_table(extracted_text)

    if not rows:
        print(" Aucun tableau DC détecté.")
        return

    print(f" {len(rows)} lignes détectées.")

    # 3. Génération Excel
    output_excel = file_path.replace(".pdf", "_DC.xlsx")

    try:
        excel.generate_excel_dc_table(
            rows,
            output_excel
        )
        print(f"\n=== Fichier Excel généré avec succès ===")
        print(output_excel)
        print("=======================================")
    except Exception as e:
        print(f"Erreur lors de la génération Excel : {e}")

if __name__ == "__main__":
    main()
