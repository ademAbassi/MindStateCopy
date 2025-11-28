import re
from ai.src.agents.govflow.services.extraction_service import ExtractionService
from ai.src.agents.govflow.services.generate_excel import ExcelService


class CalculPenalitéService:
    def __init__(self,  mois_retard=3):
        
        self.mois_retard = mois_retard

    def Penalité_table(self, extracted_text: str):
        

        rows = []
        lines = extracted_text.split("\n")

        for line in lines:
            line = line.strip()
            if not line:
                continue

            # Retirer les séparateurs | éventuels
            line = line.replace("|", " ")

            # Normaliser les espaces
            line = re.sub(r"\s+", " ", line)

            print("line:", line)

            parts = line.split()

           
            try:
                annee = parts[0]
                ca = int(parts[1].replace(" ", ""))
                resultat_net = int(parts[2].replace(" ", ""))
                is_declare = int(parts[3].replace(" ", ""))
            except:
                # Ligne non exploitable
                continue

            # 1) Résultat fiscal imposable
            resultat_fiscal = resultat_net  # version simple

            # 2) IS Calculé
            is_calcule = int(resultat_fiscal * self.taux_is)

            # 3) Écart
            ecart = is_calcule - is_declare

            # 4) Pénalités
            penalites = int(ecart * 0.20) if ecart > 0 else 0

            # 5) Majoration
            majoration = int(is_calcule * 0.0075 * self.mois_retard)

            # 6) Total dû
            total_du = is_calcule + penalites + majoration

            rows.append([
                annee,
                ca,
                resultat_net,
                resultat_fiscal,
                is_declare,
                is_calcule,
                ecart,
                penalites,
                majoration,
                total_du
            ])

        return rows


