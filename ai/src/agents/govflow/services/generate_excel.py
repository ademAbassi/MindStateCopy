import pandas as pd
class ExcelService:
    def generate_excel(self, rows, output_path):
            df = pd.DataFrame(rows, columns=[
                "Année",
                "Chiffre d'affaires HT",
                "TVA Collectée",
                "TVA Déductible",
                "TVA Due",
                "TVA Payée",
                "Écart"
            ])

            df.to_excel(output_path, index=False)
            return output_path
        
    def generate_excel_dc_table(self, rows, output_path):
        df = pd.DataFrame(
            rows,
            columns=[
                "Année",
                "Produit",
                "Quantité vendue",
                "Base taxable (HT)",
                "Taux DC",
                "DC Calculé",
                "DC Déclaré",
                "Écart"
            ]
        )

        df.to_excel(output_path, index=False)
        return output_path
    
    def generate_excel(self, rows, output_path, columns):
        df = pd.DataFrame(rows, columns=columns)
        df.to_excel(output_path, index=False)
        return output_path