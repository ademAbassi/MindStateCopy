import re
import numpy as np
import pandas as pd
from ai.src.agents.govflow.services.extraction_service import ExtractionService
import os
from pathlib import Path
from dateutil import parser
from ai.src.agents.govflow.prompts import Prompt
from ai.src.agents.govflow.services.llm_service import llm_service



class CrossTableService:

    def __init__(self):
        self.extractor = ExtractionService()
        self.llm = llm_service
    
    
    def llm_detect_and_normalize(self, table_text: str):
            prompt = Prompt.normalize_tax_table_full(table_text)
            resp = self.llm.call_llm_json(prompt)

            file_type = (resp or {}).get("file_type", "none")
            rows = (resp or {}).get("rows", [])
            df_norm = pd.DataFrame(rows)

            return file_type, df_norm

    @staticmethod
    def normalize_company_stem(file_path: str) -> str:
        """
        Nettoie le nom société à partir du fichier.
        Ex:
          "Délice_Danone_VENTES (9).pdf" -> "Délice_Danone"
          "ABC_ACHATS (2).xlsx"          -> "ABC"
        """
        stem = Path(file_path).stem  # ex: "Délice_Danone_VENTES (9)"
        stem = re.sub(r"\s*\(\d+\)$", "", stem)  # enlève " (9)" en fin
        stem = stem.replace("_VENTES", "").replace("_ventes", "")
        stem = stem.replace("_ACHATS", "").replace("_achats", "")
        return stem.strip()

         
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

        # Si format ISO clair (YYYY-MM-DD), on laisse pandas gérer sans dayfirst
        iso_match = re.match(r"^\d{4}-\d{2}-\d{2}$", s)
        if iso_match:
            dt = pd.to_datetime(s, errors="coerce")
        else:
            dt = pd.to_datetime(s, errors="coerce", dayfirst=True)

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
        
        df["year_month"] = df["date"].dt.to_period("M").astype(str)

        df["ht"] = pd.to_numeric(df["ht"], errors="coerce").fillna(0.0)
        df["tva"] = pd.to_numeric(df["tva"], errors="coerce").fillna(0.0)
        df["ttc"] = pd.to_numeric(df["ttc"], errors="coerce").fillna(0.0)

        df["client"] = df["client"].apply(self.clean_name)
        print("parse_ventes", df)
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
        
        df["year_month"] = df["date"].dt.to_period("M").astype(str)

        df["ht"] = pd.to_numeric(df["ht"], errors="coerce").fillna(0.0)
        df["tva"] = pd.to_numeric(df["tva"], errors="coerce").fillna(0.0)
        df["ttc"] = pd.to_numeric(df["ttc"], errors="coerce").fillna(0.0)

        df["fournisseur"] = df["fournisseur"].apply(self.clean_name)
        print("parse_achats", df)
        return df
    
    
     # ----------------------------
    # Groupage HT mensuel
    # ----------------------------
    def group_ht_by_month_ventes(self, df_ventes: pd.DataFrame) -> pd.DataFrame:
        g = (df_ventes
            .groupby(["client", "year_month"], as_index=False)
            .agg(
                ht_vente_mois=("ht", "sum"),
                tva_collectee=("tva", "sum"),   #  TVA Collectée
                factures_ventes=("facture", lambda x: ", ".join(x.astype(str)))
            ))
        return g


    def group_ht_by_month_achats(self, df_achats: pd.DataFrame) -> pd.DataFrame:
        g = (df_achats
            .groupby(["fournisseur", "year_month"], as_index=False)
            .agg(
                ht_achat_mois=("ht", "sum"),
                tva_deductible=("tva", "sum"),  #  TVA Déductible
                factures_achats=("facture", lambda x: ", ".join(x.astype(str)))
            ))
        return g


    
    
    def cross_match_pair(self, df_ventes: pd.DataFrame, df_achats: pd.DataFrame,
                     ventes_path: str, achats_path: str) -> pd.DataFrame:

            # fournisseur_ventes = os.path.basename(ventes_path).replace("_VENTES", "").replace(".xlsx","").replace(".pdf","")
            # client_achats = os.path.basename(achats_path).replace("_ACHATS", "").replace(".xlsx","").replace(".pdf","")
            fournisseur_ventes = self.normalize_company_stem(ventes_path)
            client_achats = self.normalize_company_stem(achats_path)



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
            # coercition numeric robuste
            if "ht" in df_ventes.columns:
                df_ventes["ht"] = pd.to_numeric(df_ventes["ht"], errors="coerce").fillna(0.0)
            else:
                df_ventes["ht"] = 0.0

            if "tva" in df_ventes.columns:
                df_ventes["tva"] = pd.to_numeric(df_ventes["tva"], errors="coerce").fillna(0.0)
            else:
                df_ventes["tva"] = 0.0

            if "client" in df_ventes.columns:
                df_ventes["client"] = df_ventes["client"].apply(self.clean_name)
            else:
                df_ventes["client"] = ""

        # fournisseur_ventes = os.path.basename(ventes_path) \
        #     .replace("_VENTES", "").replace(".xlsx", "").replace(".pdf", "")
        fournisseur_ventes = self.normalize_company_stem(ventes_path)


        # --- Grouper VENTES par mois
        ventes_mois = self.group_ht_by_month_ventes(df_ventes)

        # --- Résultat final mensuel
        global_cross = ventes_mois.copy()
        global_cross["fournisseur"] = fournisseur_ventes
        global_cross["ht_achat_mois"] = np.nan
        global_cross["factures_achats"] = None
        global_cross["statut"] = "ACHAT NON DÉCLARÉ"
        # Sécuriser numeric dès maintenant
        for col in ["ht_vente_mois", "tva_collectee", "ht_achat_mois"]:
            if col in global_cross.columns:
                global_cross[col] = pd.to_numeric(global_cross[col], errors="coerce").fillna(0.0)


        achats_dir = Path(achats_dir)
        achats_pdfs = list(achats_dir.glob("*.pdf"))

        for pdf in achats_pdfs:
            df_achats = self.load_achats_pdf(str(pdf), save_excel=True)

            # client_achats = os.path.basename(str(pdf)) \
            #     .replace("_ACHATS", "").replace(".xlsx", "").replace(".pdf", "")
            client_achats = self.normalize_company_stem(str(pdf))

            # Nettoyage fournisseur + coercition numeric
            if "fournisseur" in df_achats.columns:
                df_achats["fournisseur"] = df_achats["fournisseur"].apply(self.clean_name)
            else:
                df_achats["fournisseur"] = ""

            if "ht" in df_achats.columns:
                df_achats["ht"] = pd.to_numeric(df_achats["ht"], errors="coerce").fillna(0.0)
            else:
                df_achats["ht"] = 0.0

            if "tva" in df_achats.columns:
                df_achats["tva"] = pd.to_numeric(df_achats["tva"], errors="coerce").fillna(0.0)
            else:
                df_achats["tva"] = 0.0

            # Filtrer achats faits au fournisseur des ventes
            achats_filtre = df_achats[df_achats["fournisseur"] == fournisseur_ventes].copy()
            if achats_filtre.empty:
                continue

            achats_mois = self.group_ht_by_month_achats(achats_filtre)
            # Sécuriser numeric dans achats_mois
            if "ht_achat_mois" in achats_mois.columns:
                achats_mois["ht_achat_mois"] = pd.to_numeric(
                    achats_mois["ht_achat_mois"], errors="coerce"
                ).fillna(0.0)
            else:
                achats_mois["ht_achat_mois"] = 0.0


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

                    tol = 0.01
                    global_cross.loc[idx, "statut"] = "MATCH" if abs(ht_v - ht_a) <= tol else "NON MATCH"
                else:
                    # achat déclaré sans vente ce mois-là
                    global_cross = pd.concat([global_cross, pd.DataFrame([{
                        "client": client_achats,
                        "year_month": mois_key,
                        "ht_vente_mois": 0.0,
                        "tva_collectee": 0.0,
                        "factures_ventes": None,
                        "fournisseur": fournisseur_ventes,
                        "ht_achat_mois": ht_a,
                        "factures_achats": a["factures_achats"],
                        "statut": "VENTE NON DÉCLARÉE"
                    }])], ignore_index=True)

        # --- TRI final par mois
        global_cross["year_month"] = (
            pd.to_datetime(global_cross["year_month"], errors="coerce")
              .dt.to_period("M")
              .astype(str)
        )
        # coercition final numeric (anti dtype object)
        for col in ["ht_vente_mois", "tva_collectee", "ht_achat_mois"]:
            if col in global_cross.columns:
                global_cross[col] = pd.to_numeric(global_cross[col], errors="coerce").fillna(0.0)

        global_cross = global_cross.sort_values("year_month").reset_index(drop=True)    
       

        # --- Export
        ventes_name = Path(ventes_path).stem
        output_file = f"cross_GLOBAL_MENSUEL_{ventes_name}.xlsx"
        global_cross.to_excel(output_file, index=False)

        print(f"\n✅ Fichier global mensuel généré : {output_file}\n")
        return global_cross

        # ----------------------------
        # IS Calculé + Achats même entreprise
        # ----------------------------
    def build_is_calcule_with_achats_file(
        self,
        df_global: pd.DataFrame,
        ventes_path: str,
        achats_dir: str,
        tva_rate: float = 0.19
    ) -> pd.DataFrame:

        if df_global is None or df_global.empty:
            return pd.DataFrame(columns=[
                "year_month", "HT Vente Déclarée", "HT Vente Vérifiée",
                "HT Achat Déclarée", "TVA Collectée", "TVA Collectée Vérifiée",
                "TVA Calculée", "Ecart", "TVA Déductible",
                "TVA Déductible Vérifiée", "TVA DUE"
            ])
        v = df_global.copy()
        print("\n========== DEBUG build_is_calcule_with_achats_file ==========")
        print("DTYPES INITIAUX df_global:\n", v.dtypes)
        print("HEAD INITIALE:\n", v.head(5))
        # -----------------------
        # 0) Helpers numeric robustes
        # -----------------------
        def to_num(x):
            """
            Convertit une valeur vers float proprement :
            - gère virgules, espaces, texte parasite, NaN
            """
            if pd.isna(x):
                return 0.0
            s = str(x).strip()
            if s == "":
                return 0.0
            # enlever espaces et remplacer virgule
            s = s.replace(" ", "").replace(",", ".")
            # enlever tout sauf chiffres . et -
            s = re.sub(r"[^0-9\.\-]", "", s)
            try:
                return float(s)
            except:
                return 0.0
        # def to_num(s):
        #     """Convertit proprement en float, même si string avec virgule/espaces."""
        #     if pd.isna(s):
        #         return 0.0
        #     x = str(s).strip()
        #     if x == "":
        #         return 0.0
        #     # cas "1 234,56" ou "1,234.56"
        #     x = x.replace(" ", "")
        #     x = x.replace(",", ".")  # si virgule décimale FR
        #     return pd.to_numeric(x, errors="coerce") or 0.0

        # v = df_global.copy()
        numeric_cols = ["ht_vente_mois", "ht_achat_mois", "tva_collectee"]

        for col in numeric_cols:
            if col not in v.columns:
                v[col] = 0.0
            # DEBUG avant conversion
            bad_mask = v[col].apply(lambda x: isinstance(x, str))
            if bad_mask.any():
                print(f"\n[DEBUG] Colonne '{col}' contient du texte avant coercion:")
                print(v.loc[bad_mask, [col]].head(10))

            v[col] = v[col].apply(to_num).astype(float)

        print("\nDTYPES APRÈS COERCION:\n", v.dtypes)
        print(v[numeric_cols].head(5))
        # ==========================================================
        # 2) Vérification finale : détecter si reste du object
        # ==========================================================
        for col in numeric_cols:
            if v[col].dtype == "object":
                print(f"\n❌ ERREUR: '{col}' est toujours object après coercion.")
                print(v[[col]].head(20))
                raise ValueError(f"Colonne {col} non numérique")



        # -----------------------
        # 1) Forcer types numériques sur df_global
        # -----------------------
        # for col in ["ht_vente_mois", "ht_achat_mois", "tva_collectee"]:
        #     if col not in v.columns:
        #         v[col] = 0.0
        #     v[col] = v[col].apply(to_num).astype(float)

        # year_month sécurisé
        v["year_month"] = v["year_month"].astype(str).str.strip()
        v["year_month"] = (
            pd.to_datetime(v["year_month"], errors="coerce")
            .dt.to_period("M")
            .astype(str)
        )

        # ✅ MAX ligne (HT Vente Vérifiée ligne)
        v["HT_verifiee_ligne"] = v[["ht_vente_mois", "ht_achat_mois"]].max(axis=1)

        # ✅ TVA Calculée ligne
        v["TVA_Calculee_ligne"] = (v["HT_verifiee_ligne"] * tva_rate).round(2)

        ventes_monthly = (
            v.groupby("year_month", as_index=False)
            .agg(
                HT_Vente_Declaree=("ht_vente_mois", "sum"),
                HT_Vente_Verifiee=("HT_verifiee_ligne", "sum"),
                TVA_Collectee=("tva_collectee", "sum"),
                TVA_Calculee=("TVA_Calculee_ligne", "sum"),
            )
        )

        ventes_monthly["TVA_Collectee_Verifiee"] = (
            ventes_monthly["HT_Vente_Declaree"] * tva_rate
        ).round(2)

        ventes_monthly = ventes_monthly.sort_values("year_month").reset_index(drop=True)

        # -----------------------
        # 2) ACHATS même entreprise (fichier *_ACHATS.xlsx)
        # -----------------------
        ventes_name = Path(ventes_path).stem
        achats_file = Path(achats_dir) / f"{ventes_name.replace('_VENTES', '')}_ACHATS.xlsx"

        if not achats_file.exists():
            achats_monthly = pd.DataFrame(columns=[
                "year_month", "HT_Achat", "TVA_Deductible", "TVA_Deductible_Verifiee"
            ])
        else:
            df_achats = pd.read_excel(achats_file)
            df_achats.columns = df_achats.columns.astype(str).str.strip().str.lower()

            if "year_month" not in df_achats.columns and "date" in df_achats.columns:
                df_achats["date"] = df_achats["date"].apply(self.normalize_date_value)
                df_achats["year_month"] = df_achats["date"].dt.to_period("M").astype(str)

            if "ht" not in df_achats.columns:
                df_achats["ht"] = 0.0
            if "tva" not in df_achats.columns:
                df_achats["tva"] = 0.0

            df_achats["ht"] = df_achats["ht"].apply(to_num).astype(float)
            df_achats["tva"] = df_achats["tva"].apply(to_num).astype(float)

            achats_monthly = (
                df_achats.groupby("year_month", as_index=False)
                .agg(
                    HT_Achat=("ht", "sum"),
                    TVA_Deductible=("tva", "sum"),
                )
            )
            achats_monthly["year_month"] = (
                pd.to_datetime(achats_monthly["year_month"], errors="coerce")
                .dt.to_period("M")
                .astype(str)
            )
            achats_monthly["TVA_Deductible_Verifiee"] = (
                achats_monthly["HT_Achat"] * tva_rate
            ).round(2)

        # -----------------------
        # 3) MERGE ventes + achats
        # -----------------------
        # monthly = pd.merge(
        #     ventes_monthly, achats_monthly,
        #     on="year_month", how="outer"
        # ).fillna(0.0)
        
        
        monthly = pd.merge(ventes_monthly, achats_monthly, on="year_month", how="outer")

        # Convertit les object en types plus précis (int/float) quand c'est possible
        monthly = monthly.infer_objects(copy=False)

        # Puis seulement on met les NaN à 0.0
        monthly = monthly.fillna(0.0)


        # Forcer numeric après merge aussi
        for col in [
            "HT_Vente_Declaree", "HT_Vente_Verifiee",
            "TVA_Collectee", "TVA_Collectee_Verifiee", "TVA_Calculee",
            "HT_Achat", "TVA_Deductible", "TVA_Deductible_Verifiee"
        ]:
            if col in monthly.columns:
                monthly[col] = monthly[col].apply(to_num).astype(float)

        # -----------------------
        # 4) CALCULS finaux
        # -----------------------
        monthly["Ecart"] = (monthly["TVA_Calculee"] - monthly["TVA_Collectee"]).round(2)
        monthly["TVA_DUE"] = (monthly["TVA_Calculee"] - monthly["TVA_Deductible_Verifiee"]).round(2)

        # -----------------------
        # 5) FORMAT final colonnes
        # -----------------------
        final_df = monthly.rename(columns={
            "HT_Vente_Declaree": "HT Vente Déclarée",
            "HT_Vente_Verifiee": "HT Vente Vérifiée",
            "HT_Achat": "HT Achat Déclarée",
            "TVA_Collectee": "TVA Collectée",
            "TVA_Collectee_Verifiee": "TVA Collectée Vérifiée",
            "TVA_Calculee": "TVA Calculée",
            "TVA_Deductible": "TVA Déductible",
            "TVA_Deductible_Verifiee": "TVA Déductible Vérifiée",
            "TVA_DUE": "TVA DUE"
        })[
            [
                "year_month", "HT Vente Déclarée", "HT Vente Vérifiée",
                "TVA Collectée", "TVA Collectée Vérifiée", "TVA Calculée",
                "Ecart", "HT Achat Déclarée", "TVA Déductible",
                "TVA Déductible Vérifiée", "TVA DUE"
            ]
        ].sort_values("year_month").reset_index(drop=True)

        return final_df

    def build_is_table_yearly(
                self,
                df_monthly: pd.DataFrame,
                taux_is: float = 0.15,
                mois_retard: int = 0
            ) -> pd.DataFrame:
                """
                Construit le tableau IS ANNUEL à partir du tableau mensuel final.
                - groupby par année
                - sum des colonnes HT/TVA
                - puis applique les formules IS (RNC, RFI, IS Calculé, IS Déclaré, etc.)

                Colonnes attendues dans df_monthly:
                - year_month (format "YYYY-MM")
                - HT Vente Déclarée
                - HT Vente Vérifiée
                - HT Achat Déclarée

                Colonnes optionnelles:
                - reintegrations (si tu veux les ajouter)
                - deductions
                - mois_retard (sinon param global)
                """

                if df_monthly is None or df_monthly.empty:
                    return pd.DataFrame(columns=[
                        "Année",
                        "HT Vente Déclarée", "HT Vente Vérifiée", "HT Achat Déclarée",
                        "RNC", "reintegrations", "deductions", "RFI",
                        "Taux IS", "IS Calculé", "IS Déclaré",
                        "Écart IS", "IS dû", "Pénalités", "Majoration", "Total à payer"
                    ])

                df = df_monthly.copy()

                # ---- sécuriser year_month -> année
                df["year_month"] = df["year_month"].astype(str)
                df["Année"] = pd.to_datetime(df["year_month"] + "-01", errors="coerce").dt.year

                # ---- sécuriser colonnes numériques requises
                needed = ["HT Vente Déclarée", "HT Vente Vérifiée", "HT Achat Déclarée"]
                for col in needed:
                    df[col] = pd.to_numeric(df.get(col), errors="coerce").fillna(0.0)

                # optionnels
                if "reintegrations" not in df.columns:
                    df["reintegrations"] = 0.0
                if "deductions" not in df.columns:
                    df["deductions"] = 0.0
                if "mois_retard" not in df.columns:
                    df["mois_retard"] = mois_retard

                df["reintegrations"] = pd.to_numeric(df["reintegrations"], errors="coerce").fillna(0.0)
                df["deductions"] = pd.to_numeric(df["deductions"], errors="coerce").fillna(0.0)
                df["mois_retard"] = pd.to_numeric(df["mois_retard"], errors="coerce").fillna(0.0)

                # ---- 1) AGREGATION ANNUELLE
                yearly = (
                    df.groupby("Année", as_index=False)
                    .agg(
                        HT_Vente_Declaree=("HT Vente Déclarée", "sum"),
                        HT_Vente_Verifiee=("HT Vente Vérifiée", "sum"),
                        HT_Achat_Declaree=("HT Achat Déclarée", "sum"),
                        reintegrations=("reintegrations", "sum"),
                        deductions=("deductions", "sum"),
                        mois_retard=("mois_retard", "max")  # max ou sum selon ton choix
                    )
                )

                # ---- 2) EQUATIONS IS SUR L'ANNUEL

                # (1) RNC = Produits vérifiés - Charges déclarées
                yearly["RNC"] = (yearly["HT_Vente_Verifiee"] - yearly["HT_Achat_Declaree"]).round(2)

                # (2) RFI = RNC + Réintégrations - Déductions
                yearly["RFI"] = (yearly["RNC"] + yearly["reintegrations"] - yearly["deductions"]).round(2)

                # (3) IS Calculé = RFI * taux IS
                yearly["Taux IS"] = taux_is
                yearly["IS Calculé"] = (yearly["RFI"] * yearly["Taux IS"]).round(2)

                # ✅ IS Déclaré = (HT Vente Déclarée - HT Achat Déclarée) * taux
                yearly["IS Déclaré"] = (
                    (yearly["HT_Vente_Declaree"] - yearly["HT_Achat_Declaree"]) * yearly["Taux IS"]
                ).round(2)

                # (4) Écart IS = IS Calculé - IS Déclaré
                yearly["Écart IS"] = (yearly["IS Calculé"] - yearly["IS Déclaré"]).round(2)

                # IS dû = max(Écart, 0)
                yearly["IS dû"] = yearly["Écart IS"].clip(lower=0).round(2)

                # (5) Pénalités = IS dû * 20%
                yearly["Pénalités"] = (yearly["IS dû"] * 0.20).round(2)

                # (6) Majoration = IS dû * 0.75% * mois_retard
                yearly["Majoration"] = (yearly["IS dû"] * 0.0075 * yearly["mois_retard"]).round(2)

                # (7) Total à payer
                yearly["Total à payer"] = (
                    yearly["IS dû"] + yearly["Pénalités"] + yearly["Majoration"]
                ).round(2)

                # ---- 3) FORMAT FINAL
                final_df = yearly.rename(columns={
                    "HT_Vente_Declaree": "HT Vente Déclarée",
                    "HT_Vente_Verifiee": "HT Vente Vérifiée",
                    "HT_Achat_Declaree": "HT Achat Déclarée"
                })[
                    [
                        "Année",
                        "HT Vente Déclarée",
                        "HT Vente Vérifiée",
                        "HT Achat Déclarée",
                        "RNC",
                        "reintegrations",
                        "deductions",
                        "RFI",
                        "Taux IS",
                        "IS Calculé",
                        "IS Déclaré",
                        "Écart IS",
                        "IS dû",
                        "Pénalités",
                        "Majoration",
                        "Total à payer"
                    ]
                ].sort_values("Année").reset_index(drop=True)

                return final_df



def main():
    service = CrossTableService()

    # 1) Inputs utilisateur
    ventes_path = input(" Chemin du fichier VENTES : ").strip().strip('"')
    achats_dir  = input("Dossier contenant les ACHATS : ").strip().strip('"')

    # 2) Classification LLM pour récupérer taux_is
    taux_is = 0.15  # valeur par défaut
    classification = {}

    try:
        # on réutilise l'extractor déjà présent dans CrossTableService
        raw_text = service.extractor.extract_text(ventes_path)
        cls_prompt = Prompt.classify_document(str(raw_text))
        classification = service.llm.call_llm_json(cls_prompt)
        print("Classification LLM :", classification)

        taux_is = service.parse_taux_is(classification, default=0.15)
        print(f"Taux IS utilisé (décimal) : {taux_is}")
    except Exception as e:
        print(f"[WARN] Impossible de récupérer taux_is depuis le LLM, on utilise 0.15 : {e}")
        taux_is = 0.15

    # 3) Tableau global mensuel (cross ventes/achats)
    df_global = service.build_cross_table_global(ventes_path, achats_dir)
    print(df_global.head(20))

    # 4) IS calculé mensuel
    df_is = service.build_is_calcule_with_achats_file(
        df_global=df_global,
        ventes_path=ventes_path,
        achats_dir=achats_dir
    )

    output_file = "IS_Calcule_Mensuel_Final.xlsx"
    df_is.to_excel(output_file, index=False)
    print(df_is)
    print(f" Fichier généré : {output_file}")

    # 5) IS annuel avec le bon taux IS
    df_is_yearly = service.build_is_table_yearly(
        df_monthly=df_is,
        taux_is=taux_is,
        mois_retard=0   # ou colonne mois_retard dans df_is si tu l’ajoutes
    )

    df_is_yearly.to_excel("IS_Annuel.xlsx", index=False)
    print(df_is_yearly)


if __name__ == "__main__":
    main()


def main():
    service = CrossTableService()
    taux_is = 0.15 

    # ventes_path = r"C:\Users\NOURHENE\Documents\Projects\MINDSTATE\app\Délice_Danone_VENTES.xlsx"
    # achats_dir = r"C:\Users\NOURHENE\Downloads\ACHATS"
    ventes_path = input(" Chemin du fichier VENTES : ").strip().strip('"')
    achats_dir  = input("Dossier contenant les ACHATS : ").strip().strip('"')


    df_global = service.build_cross_table_global(ventes_path, achats_dir)
    print(df_global.head(20))
    
    df_is = service.build_is_calcule_with_achats_file(
        df_global=df_global,
        ventes_path=ventes_path,
        achats_dir=achats_dir
    )

    output_file = "IS_Calcule_Mensuel_Final.xlsx"
    df_is.to_excel(output_file, index=False)
    taux_is = 0.15

    df_is_yearly = service.build_is_table_yearly(
        df_monthly=df_is,
        taux_is=taux_is,
        mois_retard=0,
    )

    df_is_yearly.to_excel("IS_Annuel.xlsx", index=False)
    print(df_is_yearly)
    print("Fichier généré : IS_Annuel.xlsx")

    

if __name__ == "__main__":
    main()


