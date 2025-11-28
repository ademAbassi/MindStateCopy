import re
import pandas as pd
from ai.src.agents.govflow.services.extraction_service import ExtractionService


class CrossTableService:

    def __init__(self):
        self.extractor = ExtractionService()

    # ----------------------------------------------------------
    # 1. Parser générique basé sur split()
    # ----------------------------------------------------------
    def clean_line(self, line: str):
        line = line.strip()
        line = line.replace("|", " ")
        line = re.sub(r"\s+", " ", line)
        return line

    # ----------------------------------------------------------
    # 2. Parser tableau VENTES
    # Format attendu :
    # Mois Facture Date Client NIF HT TVA TTC
    # ----------------------------------------------------------
    def parse_ventes(self, text: str):
        lines = text.split("\n")
        ventes = []

        for line in lines:
            line = self.clean_line(line)
            parts = line.split(" ")

            if len(parts) < 8:
                continue  # ligne non valide

            # On ignore l'entête
            if parts[0] == "Mois" or "V" not in "".join(parts):
                continue

            mois = parts[0]
            facture = parts[1]
            date = parts[2]
            client = parts[3]
            nif = parts[4]
            ht = parts[5]
            tva = parts[6]
            ttc = parts[7]

            ventes.append({
                "mois": mois,
                "facture": facture,
                "date": date,
                "client": client,
                "nif": nif,
                "ht": ht,
                "tva": tva,
                "ttc": ttc
            })

        return pd.DataFrame(ventes)

    # ----------------------------------------------------------
    # 3. Parser tableau ACHATS
    # Format attendu :
    # Mois FactureAchat Date Fournisseur NIF HT TVA TTC ModePaiement
    # ----------------------------------------------------------
    def parse_achats(self, text: str):
        lines = text.split("\n")
        achats = []

        for line in lines:
            line = self.clean_line(line)
            parts = line.split(" ")

            if len(parts) < 9:
                continue  # ligne inutile

            if parts[0] == "Mois" or "A" not in "".join(parts):
                continue

            mois = parts[0]
            facture = parts[1]
            date = parts[2]
            fournisseur = parts[3]
            nif_f = parts[4]
            ht = parts[5]
            tva = parts[6]
            ttc = parts[7]
            mode = parts[8]

            achats.append({
                "mois": mois,
                "facture": facture,
                "date": date,
                "fournisseur": fournisseur,
                "nif_fournisseur": nif_f,
                "ht": ht,
                "tva": tva,
                "ttc": ttc,
                "mode": mode
            })

        return pd.DataFrame(achats)

    # ----------------------------------------------------------
    # 4. Générer tableau croisé
    # Condition : même date
    # ----------------------------------------------------------
    def cross_match(self, ventes_df: pd.DataFrame, achats_df: pd.DataFrame):
        results = []

        for _, v in ventes_df.iterrows():

            same_day = achats_df[achats_df["date"] == v["date"]]

            for _, a in same_day.iterrows():

                statut = "MATCH" if v["ht"] == a["ht"] else "NON MATCH"

                results.append({
                    "date": v["date"],
                    "facture_vente": v["facture"],
                    "client": v["client"],
                    "ht_vente": v["ht"],
                    "facture_achat": a["facture"],
                    "fournisseur": a["fournisseur"],
                    "ht_achat": a["ht"],
                    "statut": statut
                })

        return pd.DataFrame(results)

    # ----------------------------------------------------------
    # 5. Fonction principale
    # ----------------------------------------------------------
    def build_cross_table(self, ventes_pdf, achats_pdf):

        ventes_text = self.extractor.extract_text(ventes_pdf)
        achats_text = self.extractor.extract_text(achats_pdf)

        ventes_df = self.parse_ventes(ventes_text)
        achats_df = self.parse_achats(achats_text)

        cross_df = self.cross_match(ventes_df, achats_df)

        return cross_df


# ----------------------------------------------------------
# MAIN — exécution manuelle
# ----------------------------------------------------------
def main():
    service = CrossTableService()

    ventes_pdf = input("Chemin PDF VENTES : ").strip()
    achats_pdf = input("Chemin PDF ACHATS : ").strip()

    df = service.build_cross_table(ventes_pdf, achats_pdf)
    print(df)

    df.to_excel("cross_table.xlsx", index=False)
    print("\n Fichier généré : cross_table.xlsx\n")


if __name__ == "__main__":
    main()
