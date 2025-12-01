import re
import numpy as np
import pandas as pd
from ai.src.agents.govflow.services.extraction_service import ExtractionService
import os
from pathlib import Path
from dateutil import parser


class CrossTableService:

    def __init__(self):
        self.extractor = ExtractionService()


    
         
    def clean_line(self, line: str):
        if line is None:
            return ""
        line = str(line).strip()
        line = line.replace("|", " ")
        line = re.sub(r"\s+", " ", line)
        return line
    def clean_name(self, s: str) -> str:
        if s is None:
            return ""
        s = str(s).strip()
        s = re.sub(r"^_+", "", s)        # enlève "_" au début
        s = re.sub(r"\s+", " ", s)
        return s
    
    # Normalisation date robuste
    def normalize_date_value(self, x):
        """
        Retourne Timestamp ou NaT.
        Accepte: 2024-01-15 / 15-01-2024 / 15/01/2024 / 1/15/2024 / etc.
        """
        if pd.isna(x):
            return pd.NaT

        s = str(x).strip()
        if not s:
            return pd.NaT

        # nettoyer caractères parasites pdf: ) } ] etc
        s = re.sub(r"[)\}\]]+$", "", s).strip()

        # 1) pandas (dayfirst=True pour formats FR)
        dt = pd.to_datetime(
            s,
            errors="coerce",
            infer_datetime_format=True,
            dayfirst=True
        )
        if not pd.isna(dt):
            return dt

        # 2) dateutil (très permissif)
        try:
            return parser.parse(s, dayfirst=True, fuzzy=True)
        except Exception:
            return pd.NaT
    
    def load_achats_pdf(self, pdf_path: str, save_excel=True) -> pd.DataFrame:
        text = self.extractor.extract_text(pdf_path)
        df = self.parse_achats(text)

        if save_excel:
            xlsx_path = os.path.splitext(pdf_path)[0] + ".xlsx"
            df.to_excel(xlsx_path, index=False)

        return df
     
    # ----------------------------
    def parse_ventes(self, text: str) -> pd.DataFrame:
        lines = text.split("\n")
        ventes = []

        for line in lines:
            line = self.clean_line(line)
            parts = line.split()

            if len(parts) < 8:
                continue

            if parts[0].lower() == "mois":
                continue

            mois = parts[0]
            facture = parts[1]
            date = parts[2]

            ttc = parts[-1]
            tva = parts[-2]
            ht = parts[-3]
            nif = parts[-4]

            client = self.clean_name(" ".join(parts[3:-4]))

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

        df = pd.DataFrame(ventes)
        if df.empty:
            return df

        # normaliser
        df["date"] = df["date"].apply(self.normalize_date_value)
        df["date_str"] = df["date"].dt.strftime("%Y-%m-%d")
        df["year"] = df["date"].dt.year
        df["month"] = df["date"].dt.month
        df["year_month"] = df["date"].dt.to_period("M").astype(str)

        df["ht"] = pd.to_numeric(df["ht"], errors="coerce").fillna(0.0)
        df["tva"] = pd.to_numeric(df["tva"], errors="coerce").fillna(0.0)
        df["ttc"] = pd.to_numeric(df["ttc"], errors="coerce").fillna(0.0)

        df["client"] = df["client"].apply(self.clean_name)
        return df

    # ----------------------------
    # Parser ACHATS
    # ----------------------------
    def parse_achats(self, text: str) -> pd.DataFrame:
        if not text:
            return pd.DataFrame(columns=[
                "mois", "facture", "date", "fournisseur",
                "nif_fournisseur", "ht", "tva", "ttc", "mode"
            ])

        lines = text.split("\n")
        achats = []

        for line in lines:
            if line is None:
                continue

            line = self.clean_line(line)
            if not line:
                continue

            parts = line.split()
            if len(parts) < 9:
                continue

            if parts[0].lower() == "mois":
                continue

            mois = parts[0]
            facture = parts[1]
            date = parts[2]

            mode = parts[-1]
            ttc = parts[-2]
            tva = parts[-3]
            ht = parts[-4]
            nif_f = parts[-5]

            fournisseur = self.clean_name(" ".join(parts[3:-5]))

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

        df = pd.DataFrame(achats)
        if df.empty:
            return df

        # normaliser
        df["date"] = df["date"].apply(self.normalize_date_value)
        df["date_str"] = df["date"].dt.strftime("%Y-%m-%d")
        df["year"] = df["date"].dt.year
        df["month"] = df["date"].dt.month
        df["year_month"] = df["date"].dt.to_period("M").astype(str)

        df["ht"] = pd.to_numeric(df["ht"], errors="coerce").fillna(0.0)
        df["tva"] = pd.to_numeric(df["tva"], errors="coerce").fillna(0.0)
        df["ttc"] = pd.to_numeric(df["ttc"], errors="coerce").fillna(0.0)

        df["fournisseur"] = df["fournisseur"].apply(self.clean_name)
        return df
    
    
     # ----------------------------
    # Groupage HT mensuel
    # ----------------------------
    def group_ht_by_month_ventes(self, df_ventes: pd.DataFrame) -> pd.DataFrame:
        g = (df_ventes
            .groupby(["client", "year_month"], as_index=False)
            .agg(
                ht_vente_mois=("ht", "sum"),
                tva_collectee=("tva", "sum"),   # ✅ TVA Collectée
                factures_ventes=("facture", lambda x: ", ".join(x.astype(str)))
            ))
        return g


    def group_ht_by_month_achats(self, df_achats: pd.DataFrame) -> pd.DataFrame:
        g = (df_achats
            .groupby(["fournisseur", "year_month"], as_index=False)
            .agg(
                ht_achat_mois=("ht", "sum"),
                tva_deductible=("tva", "sum"),  # ✅ TVA Déductible
                factures_achats=("facture", lambda x: ", ".join(x.astype(str)))
            ))
        return g


    
    
    def cross_match_pair(self, df_ventes: pd.DataFrame, df_achats: pd.DataFrame,
                     ventes_path: str, achats_path: str) -> pd.DataFrame:

            fournisseur_ventes = os.path.basename(ventes_path).replace("_VENTES", "").replace(".xlsx","").replace(".pdf","")
            client_achats = os.path.basename(achats_path).replace("_ACHATS", "").replace(".xlsx","").replace(".pdf","")

            results = []

            ventes_client = df_ventes[df_ventes["client"].astype(str).str.strip() == client_achats].copy()
            achats_fournisseur = df_achats[df_achats["fournisseur"].astype(str).str.strip() == fournisseur_ventes].copy()

            # -------- SENS 1 : VENTES -> ACHATS --------
            for _, v in df_ventes.iterrows():
                client = str(v["client"]).strip()
                date_vente = str(v["date"]).strip()
                ht_vente = str(v["ht"]).strip()

                if client != client_achats:
                    results.append({
                        "date": date_vente,
                        "facture_vente": v["facture"],
                        "client": client,
                        "ht_vente": ht_vente,
                        "facture_achat": None,
                        "fournisseur": None,
                        "ht_achat": None,
                        "statut": "CLIENT DIFFERENT"
                    })
                    continue

                same_day = achats_fournisseur[achats_fournisseur["date"].astype(str).str.strip() == date_vente]

                if same_day.empty:
                    results.append({
                        "date": date_vente,
                        "facture_vente": v["facture"],
                        "client": client,
                        "ht_vente": ht_vente,
                        "facture_achat": None,
                        "fournisseur": fournisseur_ventes,
                        "ht_achat": None,
                        "statut": "AUCUN ACHAT MEME DATE"
                    })
                    continue

                for _, a in same_day.iterrows():
                    statut = "MATCH" if str(a["ht"]).strip() == ht_vente else "NON MATCH"
                    results.append({
                        "date": date_vente,
                        "facture_vente": v["facture"],
                        "client": client,
                        "ht_vente": ht_vente,
                        "facture_achat": a["facture"],
                        "fournisseur": a["fournisseur"],
                        "ht_achat": a["ht"],
                        "statut": statut
                    })

            # -------- SENS 2 : ACHATS sans VENTES --------
            dates_achats = set(achats_fournisseur["date"].astype(str).str.strip())
            dates_ventes = set(ventes_client["date"].astype(str).str.strip())
            dates_sans_ventes = dates_achats - dates_ventes

            for d in sorted(dates_sans_ventes):
                achats_ce_jour = achats_fournisseur[achats_fournisseur["date"].astype(str).str.strip() == d]
                for _, a in achats_ce_jour.iterrows():
                    results.append({
                        "date": d,
                        "facture_vente": None,
                        "client": client_achats,
                        "ht_vente": None,
                        "facture_achat": a["facture"],
                        "fournisseur": a["fournisseur"],
                        "ht_achat": a["ht"],
                        "statut": "VENTE NON DECLARÉE"
                    })

            return pd.DataFrame(results)

       

     # Construction tableau global mensuel
    # ----------------------------
    def build_cross_table_global(self, ventes_path: str, achats_dir: str) -> pd.DataFrame:
        # --- Charger VENTES
        ext = Path(ventes_path).suffix.lower()
        if ext == ".pdf":
            ventes_text = self.extractor.extract_text(ventes_path)
            df_ventes = self.parse_ventes(ventes_text)
        else:
            df_ventes = pd.read_excel(ventes_path)
            df_ventes.columns = df_ventes.columns.astype(str).str.strip().str.lower()

            # normaliser si excel non normalisé
            df_ventes["date"] = df_ventes["date"].apply(self.normalize_date_value)
            df_ventes["year_month"] = df_ventes["date"].dt.to_period("M").astype(str)
            df_ventes["ht"] = pd.to_numeric(df_ventes["ht"], errors="coerce").fillna(0.0)
            df_ventes["client"] = df_ventes["client"].apply(self.clean_name)

        fournisseur_ventes = os.path.basename(ventes_path)\
            .replace("_VENTES", "").replace(".xlsx", "").replace(".pdf", "")

        # --- Grouper VENTES par mois
        ventes_mois = self.group_ht_by_month_ventes(df_ventes)

        # --- Résultat final mensuel
        global_cross = ventes_mois.copy()
        global_cross["fournisseur"] = fournisseur_ventes
        global_cross["ht_achat_mois"] = np.nan
        global_cross["factures_achats"] = None
        global_cross["statut"] = "ACHAT NON DÉCLARÉ"

        achats_dir = Path(achats_dir)
        achats_pdfs = list(achats_dir.glob("*.pdf"))

        for pdf in achats_pdfs:
            df_achats = self.load_achats_pdf(str(pdf), save_excel=True)

            client_achats = os.path.basename(str(pdf))\
                .replace("_ACHATS", "").replace(".xlsx", "").replace(".pdf", "")

            df_achats["fournisseur"] = df_achats["fournisseur"].apply(self.clean_name)

            # Filtrer achats faits au fournisseur des ventes
            achats_filtre = df_achats[df_achats["fournisseur"] == fournisseur_ventes].copy()
            if achats_filtre.empty:
                continue

            achats_mois = self.group_ht_by_month_achats(achats_filtre)

            # ---- MATCH mensuel
            for _, a in achats_mois.iterrows():
                mois_key = a["year_month"]
                ht_a = float(a["ht_achat_mois"])

                mask = (
                    (global_cross["client"] == client_achats) &
                    (global_cross["year_month"] == mois_key)
                )

                if mask.any():
                    idx = global_cross[mask].index[0]
                    ht_v = float(global_cross.loc[idx, "ht_vente_mois"])

                    global_cross.loc[idx, "ht_achat_mois"] = ht_a
                    global_cross.loc[idx, "factures_achats"] = a["factures_achats"]

                    tol = 0.01  # tolérance (à adapter si besoin)
                    if abs(ht_v - ht_a) <= tol:
                        global_cross.loc[idx, "statut"] = "MATCH"
                    else:
                        global_cross.loc[idx, "statut"] = "NON MATCH"
                else:
                    # achat déclaré sans vente ce mois-là
                    global_cross = pd.concat([global_cross, pd.DataFrame([{
                        "client": client_achats,
                        "year_month": mois_key,
                        "ht_vente_mois": 0.0,
                        "factures_ventes": None,
                        "fournisseur": fournisseur_ventes,
                        "ht_achat_mois": ht_a,
                        "factures_achats": a["factures_achats"],
                        "statut": "VENTE NON DÉCLARÉE"
                    }])], ignore_index=True)

        # --- Export
        ventes_name = Path(ventes_path).stem
        output_file = f"cross_GLOBAL_MENSUEL_{ventes_name}.xlsx"
        global_cross.to_excel(output_file, index=False)

        print(f"\n✅ Fichier global mensuel généré : {output_file}\n")
        return global_cross


def main():
    service = CrossTableService()

    ventes_path = r"C:\Users\NOURHENE\Documents\Projects\MINDSTATE\app\Délice_Danone_VENTES.xlsx"
    achats_dir = r"C:\Users\NOURHENE\Downloads\ACHATS"

    df_global = service.build_cross_table_global(ventes_path, achats_dir)
    
    print(df_global.head(20))


if __name__ == "__main__":
    main()
