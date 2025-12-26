import re
import numpy as np
import pandas as pd
from ai.src.agents.govflow_langchain.services.extraction_service import ExtractionService
import os
from pathlib import Path
from dateutil import parser
from ai.src.agents.govflow_langchain.prompts import Prompt
from ai.src.agents.govflow_langchain.services.llm_service import llm_service
from ai.src.clients.object.minio_storage import list_objects, download_file
import tempfile
from ai.src.agents.govflow_langchain.db.db_utils import get_iu_for_minio_object, load_company_iu_mapping

class _MinioServiceLocal:
                def list_objects(self, prefix: str, suffix: str = None):
                    objs = list_objects(prefix=prefix)
                    if suffix:
                        objs = [o for o in objs if o.endswith(suffix)]
                    return objs

                def get_object(self, object_name: str) -> str:
                    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".xlsx")
                    tmp.close()
                    download_file(object_name.lstrip("/"), tmp.name)
                    return tmp.name

          
class CrossTableService:

    def __init__(self):
        self.extractor = ExtractionService()
        self.llm = llm_service
        self.minio_service = _MinioServiceLocal()
        self.company_iu_map = load_company_iu_mapping() 
        
        
#     company_iu_table = {
#     "Délice_Danone": 29931184,
#     "Superette_Ahlem": 76555948,
#     "MG_Max": 60059964,
#     # ajoute toutes tes sociétés ici
# } 
#     company_iu_table = {"QualiProd": 48878402,
# "AgroMarket": 56486047,
# "DistribFood": 60122717,
# "FreshImport": 77207668,
# "Superette_Ahlem": 76555948,
# "MG_Max": 60059964,
# "Monoprix": 29931184,
# "Délice_Danone": 59704477}

    
    
    def llm_detect_and_normalize(self, table_text: str):
            prompt = Prompt.normalize_tax_table_full(table_text)
            resp = self.llm.call_llm_json(prompt)

            file_type = (resp or {}).get("file_type", "none")
            rows = (resp or {}).get("rows", [])
            df_norm = pd.DataFrame(rows)

            return file_type, df_norm

    # @staticmethod
    # def normalize_company_stem(file_path: str) -> str:
    #     """
    #     Nettoie le nom société à partir du fichier.
    #     Ex:
    #       "Délice_Danone_VENTES (9).pdf" -> "Délice_Danone"
    #       "ABC_ACHATS (2).xlsx"          -> "ABC"
    #     """
    #     stem = Path(file_path).stem  # ex: "Délice_Danone_VENTES (9)"
    #     stem = re.sub(r"\s*\(\d+\)$", "", stem)  # enlève " (9)" en fin
    #     stem = stem.replace("_VENTES", "").replace("_ventes", "")
    #     stem = stem.replace("_ACHATS", "").replace("_achats", "")
    #     return stem.strip()
    
    @staticmethod
    def normalize_company_stem(file_path: str) -> str:
        stem = Path(file_path).stem
        stem = re.sub(r"\s*\(\d+\)$", "", stem) 

        # Supprimer tout ce qui vient après ACHATS / VENTES
        stem = re.split(r"_ACHATS|_VENTES", stem, flags=re.IGNORECASE)[0]

        # Supprimer suffixes normalisés
        stem = re.sub(r"__normalized.*$", "", stem, flags=re.IGNORECASE)

        # Nettoyage final
        stem = stem.strip("_ ").strip()
        return stem


         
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
            iu = parts[-4]

            client = self.clean_name(" ".join(parts[3:-4]))

            ventes.append({
                "mois": mois,
                "facture": facture,
                "date": date,
                "client": client,
                "iu": iu,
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
        df["iu"] = df["iu"]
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
                "iu", "ht", "tva", "ttc", "mode"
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
            iu_f = parts[-5]

            fournisseur = self.clean_name(" ".join(parts[3:-5]))

            achats.append({
                "mois": mois,
                "facture": facture,
                "date": date,
                "fournisseur": fournisseur,
                "iu": iu_f,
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
        df["iu"] = df["iu"].astype(str)
        print("parse_achats", df)
        return df
    
    
     # ----------------------------
    # Groupage HT mensuel
    # ----------------------------
    # def group_ht_by_month_ventes(self, df_ventes: pd.DataFrame) -> pd.DataFrame:
    #     g = (df_ventes
    #         .groupby(["client", "year_month"], as_index=False)
    #         .agg(
    #             ht_vente_mois=("ht", "sum"),
    #             tva_collectee=("tva", "sum"),   #  TVA Collectée
    #             factures_ventes=("facture", lambda x: ", ".join(x.astype(str)))
    #         ))
    #     return g
    
    # def group_ht_by_month_ventes(self, df_ventes: pd.DataFrame) -> pd.DataFrame:
    #         # Sécurités
    #         if "client_iu" not in df_ventes.columns:
    #             df_ventes["client_iu"] = ""
    #         if "client" not in df_ventes.columns:
    #             df_ventes["client"] = ""
    #         if "year_month" not in df_ventes.columns:
    #             raise ValueError("year_month manquant dans df_ventes")

    #         g = (
    #             df_ventes
    #             .groupby(["client_iu", "year_month"], as_index=False)
    #             .agg(
    #                 client=("client", lambda x: x.dropna().iloc[0] if not x.dropna().empty else ""),
    #                 ht_vente_mois=("ht", "sum"),
    #                 tva_collectee=("tva", "sum"),
    #                 factures_ventes=("facture", lambda x: ", ".join(x.astype(str)))
    #             )
    #         )

    #         return g
    def group_ht_by_month_ventes(self, df_ventes: pd.DataFrame) -> pd.DataFrame:
        df_ventes["client_iu"] = df_ventes["client_iu"].astype(str).str.strip()
        df_ventes["year_month"] = pd.to_datetime(df_ventes["date"]).dt.to_period("M").astype(str)
        df_ventes["client"] = df_ventes["client"].astype(str).str.strip()

        g = (
            df_ventes
            .groupby(["client_iu", "year_month"], as_index=False)
            .agg(
                client=("client", lambda x: x.dropna().iloc[0] if not x.dropna().empty else ""),
                ht_vente_mois=("ht", "sum"),
                tva_collectee=("tva", "sum"),
                factures_ventes=("facture", lambda x: ", ".join(sorted(x.astype(str))))
            )
        )
       
        
        print("sssssssssssssssssssssssssssss", g)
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

       

    #  Construction tableau global mensuel

    # def build_cross_table_global(self, ventes_path: str, achats_dir: str) -> pd.DataFrame:
    #     # --- Charger VENTES
    #     ext = Path(ventes_path).suffix.lower()
    #     if ext == ".pdf":
    #         ventes_text = self.extractor.extract_text(ventes_path)
    #         df_ventes = self.parse_ventes(ventes_text)
    #     else:
    #         df_ventes = pd.read_excel(ventes_path)
    #         df_ventes.columns = df_ventes.columns.astype(str).str.strip().str.lower()

    #         # normaliser si excel non normalisé
    #         df_ventes["date"] = df_ventes["date"].apply(self.normalize_date_value)
    #         df_ventes["year_month"] = df_ventes["date"].dt.to_period("M").astype(str)
    #         # coercition numeric robuste
    #         if "ht" in df_ventes.columns:
    #             df_ventes["ht"] = pd.to_numeric(df_ventes["ht"], errors="coerce").fillna(0.0)
    #         else:
    #             df_ventes["ht"] = 0.0

    #         if "tva" in df_ventes.columns:
    #             df_ventes["tva"] = pd.to_numeric(df_ventes["tva"], errors="coerce").fillna(0.0)
    #         else:
    #             df_ventes["tva"] = 0.0

    #         if "client" in df_ventes.columns:
    #             df_ventes["client"] = df_ventes["client"].apply(self.clean_name)
    #         else:
    #             df_ventes["client"] = ""

    #     # fournisseur_ventes = os.path.basename(ventes_path) \
    #     #     .replace("_VENTES", "").replace(".xlsx", "").replace(".pdf", "")
    #     fournisseur_ventes = self.normalize_company_stem(ventes_path)


    #     # --- Grouper VENTES par mois
    #     ventes_mois = self.group_ht_by_month_ventes(df_ventes)

    #     # --- Résultat final mensuel
    #     global_cross = ventes_mois.copy()
    #     global_cross["fournisseur"] = fournisseur_ventes
    #     global_cross["ht_achat_mois"] = np.nan
    #     global_cross["factures_achats"] = None
    #     global_cross["statut"] = "ACHAT NON DÉCLARÉ"
    #     # Sécuriser numeric dès maintenant
    #     for col in ["ht_vente_mois", "tva_collectee", "ht_achat_mois"]:
    #         if col in global_cross.columns:
    #             global_cross[col] = pd.to_numeric(global_cross[col], errors="coerce").fillna(0.0)


    #     achats_dir = Path(achats_dir)
    #     achats_pdfs = list(achats_dir.glob("*.pdf"))

    #     for pdf in achats_pdfs:
    #         df_achats = self.load_achats_pdf(str(pdf), save_excel=True)

    #         # client_achats = os.path.basename(str(pdf)) \
    #         #     .replace("_ACHATS", "").replace(".xlsx", "").replace(".pdf", "")
    #         client_achats = self.normalize_company_stem(str(pdf))

    #         # Nettoyage fournisseur + coercition numeric
    #         if "fournisseur" in df_achats.columns:
    #             df_achats["fournisseur"] = df_achats["fournisseur"].apply(self.clean_name)
    #         else:
    #             df_achats["fournisseur"] = ""

    #         if "ht" in df_achats.columns:
    #             df_achats["ht"] = pd.to_numeric(df_achats["ht"], errors="coerce").fillna(0.0)
    #         else:
    #             df_achats["ht"] = 0.0

    #         if "tva" in df_achats.columns:
    #             df_achats["tva"] = pd.to_numeric(df_achats["tva"], errors="coerce").fillna(0.0)
    #         else:
    #             df_achats["tva"] = 0.0

    #         # Filtrer achats faits au fournisseur des ventes
    #         achats_filtre = df_achats[df_achats["fournisseur"] == fournisseur_ventes].copy()
    #         if achats_filtre.empty:
    #             continue

    #         achats_mois = self.group_ht_by_month_achats(achats_filtre)
    #         # Sécuriser numeric dans achats_mois
    #         if "ht_achat_mois" in achats_mois.columns:
    #             achats_mois["ht_achat_mois"] = pd.to_numeric(
    #                 achats_mois["ht_achat_mois"], errors="coerce"
    #             ).fillna(0.0)
    #         else:
    #             achats_mois["ht_achat_mois"] = 0.0


    #         # ---- MATCH mensuel
    #         for _, a in achats_mois.iterrows():
    #             mois_key = a["year_month"]
    #             ht_a = float(a["ht_achat_mois"])

    #             mask = (
    #                 (global_cross["client"] == client_achats) &
    #                 (global_cross["year_month"] == mois_key)
    #             )

    #             if mask.any():
    #                 idx = global_cross[mask].index[0]
    #                 ht_v = float(global_cross.loc[idx, "ht_vente_mois"])

    #                 global_cross.loc[idx, "ht_achat_mois"] = ht_a
    #                 global_cross.loc[idx, "factures_achats"] = a["factures_achats"]

    #                 tol = 0.01
    #                 global_cross.loc[idx, "statut"] = "MATCH" if abs(ht_v - ht_a) <= tol else "NON MATCH"
    #             else:
    #                 # achat déclaré sans vente ce mois-là
    #                 global_cross = pd.concat([global_cross, pd.DataFrame([{
    #                     "client": client_achats,
    #                     "year_month": mois_key,
    #                     "ht_vente_mois": 0.0,
    #                     "tva_collectee": 0.0,
    #                     "factures_ventes": None,
    #                     "fournisseur": fournisseur_ventes,
    #                     "ht_achat_mois": ht_a,
    #                     "factures_achats": a["factures_achats"],
    #                     "statut": "VENTE NON DÉCLARÉE"
    #                 }])], ignore_index=True)

    #     # --- TRI final par mois
    #     global_cross["year_month"] = (
    #         pd.to_datetime(global_cross["year_month"], errors="coerce")
    #           .dt.to_period("M")
    #           .astype(str)
    #     )
    #     # coercition final numeric (anti dtype object)
    #     for col in ["ht_vente_mois", "tva_collectee", "ht_achat_mois"]:
    #         if col in global_cross.columns:
    #             global_cross[col] = pd.to_numeric(global_cross[col], errors="coerce").fillna(0.0)

    #     global_cross = global_cross.sort_values("year_month").reset_index(drop=True)    
       

    #     # --- Export
    #     ventes_name = Path(ventes_path).stem
    #     output_file = f"cross_GLOBAL_MENSUEL_{ventes_name}.xlsx"
    #     global_cross.to_excel(output_file, index=False)

    #     print(f"\n✅ Fichier global mensuel généré : {output_file}\n")
    #     return global_cross
    
    
   
    
    def build_cross_table_global(self, ventes_path: str, achats_dir: str, seller_iu: str = None) -> pd.DataFrame:
        # --- Charger VENTES
        ext = Path(ventes_path).suffix.lower()
        if ext == ".pdf":
            ventes_text = self.extractor.extract_text(ventes_path)
            df_ventes = self.parse_ventes(ventes_text)
            # CRITICAL FIX: Add client_iu column for PDF path (matching Excel path)
            if "iu" in df_ventes.columns:
                df_ventes["client_iu"] = df_ventes["iu"]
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
            
            if "iu" in df_ventes.columns:
                df_ventes["client_iu"] = df_ventes["iu"]
            
        # fournisseur_ventes = os.path.basename(ventes_path) \
        #     .replace("_VENTES", "").replace(".xlsx", "").replace(".pdf", "")
        fournisseur_ventes_name = self.normalize_company_stem(ventes_path)
        # CRITICAL FIX: If seller_iu is provided, always use it instead of inferring from file name
        if seller_iu is not None:
            fournisseur_iu = seller_iu
            print(f"[DEBUG] Using provided seller_iu: {fournisseur_iu}")
        else:
            fournisseur_iu = self.company_iu_map.get(fournisseur_ventes_name, fournisseur_ventes_name)
            print(f"[DEBUG] Inferred fournisseur_iu from file name: {fournisseur_iu}")

        print("eeeeeeeeeeeeeeeeeeeeeeedf_ventes:", df_ventes)
        # --- Grouper VENTES par mois
        ventes_mois = self.group_ht_by_month_ventes(df_ventes)

        # --- Résultat final mensuel
        global_cross = ventes_mois.copy()
        print("zzzzzzzzzzzzzzzzzzzzzfournisseur_iu:", global_cross)
        global_cross["client_iu"] = ventes_mois["client_iu"]
        print("yyyyyyyyyyyyyyyyyyyyyyclient_iu:", global_cross["client_iu"])
        global_cross["fournisseur_iu"] = fournisseur_iu
        global_cross["ht_achat_mois"] = np.nan
        global_cross["factures_achats"] = None
        global_cross["statut"] = "ACHAT NON DÉCLARÉ"
        # Sécuriser numeric dès maintenant
        for col in ["ht_vente_mois", "tva_collectee", "ht_achat_mois"]:
            if col in global_cross.columns:
                global_cross[col] = pd.to_numeric(global_cross[col], errors="coerce").fillna(0.0)


        achats_dir = Path(achats_dir)
        # CRITICAL: Ne charger QUE les fichiers NORMALISÉS, pas les originaux
        achats_pdfs = list(achats_dir.glob("*__normalized_achats.xlsx"))
        print("achats_dir:", achats_dir)
        print("achats_pdfs (normalized only):", achats_pdfs)

        for pdf in achats_pdfs:
            print("pdf:", pdf)
            # df_achats = self.load_achats_pdf(str(pdf), save_excel=True)
            df_achats = pd.read_excel(str(pdf))
            print("dddddddddddddddddddddddf_achats:", df_achats)

            # client_achats = os.path.basename(str(pdf)) \
            #     .replace("_ACHATS", "").replace(".xlsx", "").replace(".pdf", "")
            client_achats_name = self.normalize_company_stem(str(pdf))
            client_iu = self.company_iu_map.get(client_achats_name, client_achats_name)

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
                
            print("mmmmmmmmmmmmmmmmmmmmmmmmmmm")
            
            print("fournisseur_iu:", fournisseur_iu)
            print("df_achats[iu]",  df_achats["iu"])
            df_achats["iu"] = df_achats["iu"].astype(str).str.replace(r'\s+', '', regex=True)
            fournisseur_iu = str(fournisseur_iu).replace(' ', '')
            print(f"fournisseur_iu type: {type(fournisseur_iu)}")
            print(f"fournisseur_iu type: {type(df_achats["iu"])}")
            print(f"df_achats['iu'] unique:", df_achats["iu"].unique())
            print("achats_filtre:", df_achats[df_achats["iu"] == fournisseur_iu])



            # Filtrer achats faits au fournisseur des ventes
            achats_filtre = df_achats[df_achats["iu"] == fournisseur_iu].copy()
            print("nnnnnnnnnnnnnnnnnnnnnnn", achats_filtre)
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
                
                print("global_cross[client_iu]:", global_cross["client_iu"])
                print("client_iu:", client_iu)
                

                mask = (
                    (global_cross["client_iu"] == client_iu) &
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
                        "client_iu": client_iu,
                        "year_month": mois_key,
                        "ht_vente_mois": 0.0,
                        "tva_collectee": 0.0,
                        "factures_ventes": None,
                        "fournisseur_iu": fournisseur_iu,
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

        print(f"\n Fichier global mensuel généré : {output_file}\n")
        return global_cross
    
    
    
    
    
    
    

        # ----------------------------
        # IS Calculé + Achats même entreprise
        # ----------------------------



    # def build_is_calcule_with_achats_file(
    #     self,
    #     df_global: pd.DataFrame,
    #     ventes_object_name: str,   
    #     tva_rate: float = 0.19
    # ) -> pd.DataFrame:
            
            

    #         # ======================================================
    #         # 0) Sécurité
    #         # ======================================================
    #         if df_global is None or df_global.empty:
    #             return pd.DataFrame()

    #         df = df_global.copy()

    #         # ======================================================
    #         # 1) Helper numérique
    #         # ======================================================
    #         def to_num(x):
    #             if pd.isna(x):
    #                 return 0.0
    #             s = str(x).strip()
    #             if not s:
    #                 return 0.0
    #             s = s.replace(" ", "").replace(",", ".")
    #             s = re.sub(r"[^0-9\.\-]", "", s)
    #             try:
    #                 return float(s)
    #             except Exception:
    #                 return 0.0

    #         # ======================================================
    #         # 2) Normalisation df_global
    #         # ======================================================
    #         for col in ["ht_vente_mois", "ht_achat_mois", "tva_collectee"]:
    #             if col not in df.columns:
    #                 df[col] = 0.0
    #             df[col] = df[col].apply(to_num)

    #         df["year_month"] = (
    #             pd.to_datetime(df["year_month"], errors="coerce")
    #             .dt.to_period("M")
    #             .astype(str)
    #         )

    #         # ======================================================
    #         # 3) Calculs VENTES
    #         # ======================================================
    #         df["HT_verifiee_ligne"] = df[["ht_vente_mois", "ht_achat_mois"]].max(axis=1)
    #         df["TVA_Calculee_ligne"] = (df["HT_verifiee_ligne"] * tva_rate).round(2)

    #         ventes_monthly = (
    #             df.groupby("year_month", as_index=False)
    #             .agg(
    #                 HT_Vente_Declaree=("ht_vente_mois", "sum"),
    #                 HT_Vente_Verifiee=("HT_verifiee_ligne", "sum"),
    #                 TVA_Collectee=("tva_collectee", "sum"),
    #                 TVA_Calculee=("TVA_Calculee_ligne", "sum"),
    #             )
    #         )

    #         ventes_monthly["TVA_Collectee_Verifiee"] = (
    #             ventes_monthly["HT_Vente_Declaree"] * tva_rate
    #         ).round(2)

    #         # ======================================================
    #         # 4) DÉTECTION ACHATS (MinIO)
    #         # ======================================================
    #         ventes_stem = Path(ventes_object_name).stem
    #         company = ventes_stem.replace("_VENTES", "").replace("_ventes", "")
            

        

    #         achats_candidates = list_objects(prefix=f"Fiscal & Accounting/achats/{company}_ACHATS")

    #         normalized = [
    #             obj for obj in achats_candidates
    #             if "__normalized_" in obj
    #         ]

    #         if normalized:
    #             achats_object = normalized[0]
    #             print(f"[INFO] ACHATS normalisé utilisé : {achats_object}")
    #         else:
    #             achats_object = f"{company}_ACHATS.xlsx"
    #             print(f"[INFO] ACHATS brut utilisé : {achats_object}")

    #         # ======================================================
    #         # 5) Chargement ACHATS depuis MinIO
    #         # ======================================================
    #         try:
    #             print("achats_object", achats_object)
    #             achats_file_path = self.minio_service.get_object(achats_object)
    #             df_achats = pd.read_excel(achats_file_path)
    #             print("df_achats", df_achats)
    #         except Exception:
    #             # aucun fichier achats
    #             df_achats = pd.DataFrame(columns=["year_month", "ht", "tva"])

    #         # ======================================================
    #         # 6) Normalisation colonnes ACHATS
    #         # ======================================================
    #         if not df_achats.empty:
    #             df_achats.columns = (
    #                 df_achats.columns.astype(str)
    #                 .str.strip()
    #                 .str.lower()
    #             )

    #             df_achats = df_achats.rename(columns={
    #                 "ht achat": "ht",
    #                 "ht_achat": "ht",
    #                 "ht achats": "ht",
    #                 "tva deductible": "tva",
    #                 "tva_deductible": "tva",
    #                 "tva déductible": "tva",
    #             })

    #             if "year_month" not in df_achats.columns:
    #                 if "date" in df_achats.columns:
    #                     df_achats["date"] = pd.to_datetime(
    #                         df_achats["date"], errors="coerce"
    #                     )
    #                     df_achats["year_month"] = (
    #                         df_achats["date"]
    #                         .dt.to_period("M")
    #                         .astype(str)
    #                     )
    #                 else:
    #                     df_achats["year_month"] = None

    #             df_achats["ht"] = df_achats.get("ht", 0).apply(to_num)
    #             df_achats["tva"] = df_achats.get("tva", 0).apply(to_num)

    #             achats_monthly = (
    #                 df_achats.groupby("year_month", as_index=False)
    #                 .agg(
    #                     HT_Achat=("ht", "sum"),
    #                     TVA_Deductible=("tva", "sum"),
    #                 )
    #             )

    #             achats_monthly["TVA_Deductible_Verifiee"] = (
    #                 achats_monthly["HT_Achat"] * tva_rate
    #             ).round(2)
    #         else:
    #             achats_monthly = pd.DataFrame(
    #                 columns=["year_month", "HT_Achat", "TVA_Deductible", "TVA_Deductible_Verifiee"]
    #             )

    #         # ======================================================
    #         # 7) MERGE FINAL
    #         # ======================================================
    #         monthly = pd.merge(
    #             ventes_monthly,
    #             achats_monthly,
    #             on="year_month",
    #             how="outer"
    #         ).fillna(0.0)

    #         for col in monthly.columns:
    #             if col != "year_month":
    #                 monthly[col] = monthly[col].apply(to_num)

    #         monthly["Ecart"] = (monthly["TVA_Calculee"] - monthly["TVA_Collectee"]).round(2)
    #         monthly["TVA_DUE"] = (
    #             monthly["TVA_Calculee"] - monthly["TVA_Deductible_Verifiee"]
    #         ).round(2)

    #         # ======================================================
    #         # 8) FORMAT FINAL
    #         # ======================================================
    #         final_df = monthly.rename(columns={
    #             "HT_Vente_Declaree": "HT Vente Déclarée",
    #             "HT_Vente_Verifiee": "HT Vente Vérifiée",
    #             "HT_Achat": "HT Achat Déclarée",
    #             "TVA_Collectee": "TVA Collectée",
    #             "TVA_Collectee_Verifiee": "TVA Collectée Vérifiée",
    #             "TVA_Calculee": "TVA Calculée",
    #             "TVA_Deductible": "TVA Déductible",
    #             "TVA_Deductible_Verifiee": "TVA Déductible Vérifiée",
    #             "TVA_DUE": "TVA DUE"
    #         })[
    #             [
    #                 "year_month",
    #                 "HT Vente Déclarée",
    #                 "HT Vente Vérifiée",
    #                 "TVA Collectée",
    #                 "TVA Collectée Vérifiée",
    #                 "TVA Calculée",
    #                 "Ecart",
    #                 "HT Achat Déclarée",
    #                 "TVA Déductible",
    #                 "TVA Déductible Vérifiée",
    #                 "TVA DUE"
    #             ]
    #         ].sort_values("year_month").reset_index(drop=True)

    #         return final_df
    
    def build_is_calcule_with_achats_file(
        self,
        df_global: pd.DataFrame,
        ventes_object_name: str,   
        tva_rate: float = 0.19,
        seller_iu: str = None
    ) -> pd.DataFrame:
            
            

            # ======================================================
            # 0) Sécurité
            # ======================================================
            if df_global is None or df_global.empty:
                return pd.DataFrame()

            df = df_global.copy()

            # ======================================================
            # 1) Helper numérique
            # ======================================================
            def to_num(x):
                if pd.isna(x):
                    return 0.0
                s = str(x).strip()
                if not s:
                    return 0.0
                s = s.replace(" ", "").replace(",", ".")
                s = re.sub(r"[^0-9\.\-]", "", s)
                try:
                    return float(s)
                except Exception:
                    return 0.0

            # ======================================================
            # 2) Normalisation df_global
            # ======================================================
            for col in ["ht_vente_mois", "ht_achat_mois", "tva_collectee"]:
                if col not in df.columns:
                    df[col] = 0.0
                df[col] = df[col].apply(to_num)

            df["year_month"] = (
                pd.to_datetime(df["year_month"], errors="coerce")
                .dt.to_period("M")
                .astype(str)
            )

            # ======================================================
            # 3) Calculs VENTES
            # ======================================================
            df["HT_verifiee_ligne"] = df[["ht_vente_mois", "ht_achat_mois"]].max(axis=1)
            df["TVA_Calculee_ligne"] = (df["HT_verifiee_ligne"] * tva_rate).round(2)

            ventes_monthly = (
                df.groupby("year_month", as_index=False)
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


            # ======================================================
            # 4) DÉTECTION ACHATS par IU dans la base de données
            # ======================================================
            print("ventes_object_name:", ventes_object_name)
            ventes_stem = Path(ventes_object_name).stem
            print("ventes_stem:", ventes_stem)
            
            company_name = self.normalize_company_stem(ventes_stem)
            print("company_name:", company_name)    
            
            # CRITICAL: Always use seller_iu if provided
            if seller_iu is not None:
                company_iu = seller_iu
                print(f"[DEBUG] Using provided seller_iu: {company_iu}")
            else:
                company_iu = self.company_iu_map.get(company_name, company_name)
                print(f"[DEBUG] Inferred company_iu from file name: {company_iu}")
            
            # Query database for ACHATS file by IU
            from ai.src.agents.govflow_langchain.db.db_utils import get_achats_minio_url_by_iu
            achats_minio_url = get_achats_minio_url_by_iu(company_iu)
            
            df_achats = pd.DataFrame(columns=["year_month", "ht", "tva"])
            
            if achats_minio_url:
                # STEP 1 SUCCESS: Found company's own ACHATS file in database
                # Extract object name from URL
                try:
                    # achats_minio_url format: http://localhost:9000/mindstate/Fiscal%20%26%20Accounting/achats/...
                    from urllib.parse import unquote, urlparse
                    parsed_url = urlparse(achats_minio_url)
                    object_path = parsed_url.path.lstrip('/')  # Remove leading /
                    if object_path.startswith('mindstate/'):
                        object_path = object_path[len('mindstate/'):]  # Remove bucket name
                    achats_object = unquote(object_path)  # Decode URL encoding
                    
                    print(f"[INFO] ACHATS file found in database for company {company_name} / IU {company_iu}")
                    print(f"[INFO] ACHATS utilisé : {achats_object}")
                    
                    achats_file_path = self.minio_service.get_object(achats_object)
                    df_achats = pd.read_excel(achats_file_path)
                    print(f"[DEBUG] Loaded ACHATS file with {len(df_achats)} rows")
                except Exception as e:
                    print(f"[ERROR] Failed to load ACHATS file from {achats_minio_url}: {e}")
                    df_achats = pd.DataFrame(columns=["year_month", "ht", "tva"])
            else:
                # ======================================================
                # STEP 2: Fallback - Scan OTHER VENTES files  
                # to find where this company appears as a client
                # ======================================================
                print(f"[INFO] No ACHATS file found in database for company {company_name} / IU {company_iu}")
                print(f"[INFO] Fallback: Scanning OTHER VENTES files to find purchases by IU {company_iu}")
                
                ventes_candidates = list_objects(prefix=f"Fiscal & Accounting/ventes/")
                # Exclude the current VENTES file being processed
                current_ventes_name = Path(ventes_object_name).name
                other_ventes = [v for v in ventes_candidates if Path(v).name != current_ventes_name]
                
                print(f"[DEBUG] Found {len(other_ventes)} OTHER VENTES files to scan (excluding {current_ventes_name})")
                
                # Aggregated purchases from all OTHER VENTES files
                all_purchases = []
                
                for ventes_file in other_ventes:
                    try:
                        ventes_path_temp = self.minio_service.get_object(ventes_file)
                        df_other_ventes = pd.read_excel(ventes_path_temp)
                        
                        # Normalize column names
                        df_other_ventes.columns = df_other_ventes.columns.astype(str).str.strip().str.lower()
                        
                        # Check if this VENTES file has our company as a client
                        if "iu" in df_other_ventes.columns or "client_iu" in df_other_ventes.columns:
                            iu_col = "client_iu" if "client_iu" in df_other_ventes.columns else "iu"
                            
                            # Filter rows where client_iu matches our company_iu
                            df_other_ventes[iu_col] = df_other_ventes[iu_col].astype(str).str.strip()
                            company_iu_str = str(company_iu).strip()
                            
                            purchases = df_other_ventes[df_other_ventes[iu_col] == company_iu_str].copy()
                            
                            if not purchases.empty:
                                print(f"[DEBUG] Found {len(purchases)} purchases by {company_iu} in {Path(ventes_file).name}")
                                
                                # Extract HT and TVA from these purchases
                                # In VENTES files, HT = amount sold TO this client = their purchase
                                if "ht" in purchases.columns and "tva" in purchases.columns:
                                    if "date" in purchases.columns:
                                        purchases["date"] = pd.to_datetime(purchases["date"], errors="coerce")
                                        purchases["year_month"] = purchases["date"].dt.to_period("M").astype(str)
                                    elif "year_month" not in purchases.columns:
                                        purchases["year_month"] = None
                                    
                                    for _, row in purchases.iterrows():
                                        all_purchases.append({
                                            "year_month": row.get("year_month"),
                                            "ht": row.get("ht", 0),
                                            "tva": row.get("tva", 0),
                                            "source_file": Path(ventes_file).name
                                        })
                    except Exception as e:
                        print(f"[DEBUG] Error processing {ventes_file}: {e}")
                        continue
                
                if all_purchases:
                    print(f"[INFO] Cross-reference: Found {len(all_purchases)} purchases by {company_name} (IU {company_iu})")
                    df_achats = pd.DataFrame(all_purchases)
                    # Don't need to process further, will be aggregated in section 6
                else:
                    print(f"[INFO] No purchases found in OTHER VENTES files for IU {company_iu}")
                    print(f"[INFO] HT Achat will be set to 0")
                    # df_achats already initialized as empty DataFrame above

            # ======================================================
            # 6) Normalisation colonnes ACHATS
            # ======================================================
            if not df_achats.empty:
                df_achats.columns = (
                    df_achats.columns.astype(str)
                    .str.strip()
                    .str.lower()
                )

                df_achats = df_achats.rename(columns={
                    "ht achat": "ht",
                    "ht_achat": "ht",
                    "ht achats": "ht",
                    "tva deductible": "tva",
                    "tva_deductible": "tva",
                    "tva déductible": "tva",
                })

                if "year_month" not in df_achats.columns:
                    if "date" in df_achats.columns:
                        df_achats["date"] = pd.to_datetime(
                            df_achats["date"], errors="coerce"
                        )
                        df_achats["year_month"] = (
                            df_achats["date"]
                            .dt.to_period("M")
                            .astype(str)
                        )
                    else:
                        df_achats["year_month"] = None

                df_achats["ht"] = df_achats.get("ht", 0).apply(to_num)
                df_achats["tva"] = df_achats.get("tva", 0).apply(to_num)

                achats_monthly = (
                    df_achats.groupby("year_month", as_index=False)
                    .agg(
                        HT_Achat=("ht", "sum"),
                        TVA_Deductible=("tva", "sum"),
                    )
                )

                achats_monthly["TVA_Deductible_Verifiee"] = (
                    achats_monthly["HT_Achat"] * tva_rate
                ).round(2)
            else:
                achats_monthly = pd.DataFrame(
                    columns=["year_month", "HT_Achat", "TVA_Deductible", "TVA_Deductible_Verifiee"]
                )

            # ======================================================
            # 7) MERGE FINAL
            # ======================================================
            monthly = pd.merge(
                ventes_monthly,
                achats_monthly,
                on="year_month",
                how="outer"
            ).fillna(0.0)

            for col in monthly.columns:
                if col != "year_month":
                    monthly[col] = monthly[col].apply(to_num)

            monthly["Ecart"] = (monthly["TVA_Calculee"] - monthly["TVA_Collectee"]).round(2)
            monthly["TVA_DUE"] = (
                monthly["TVA_Calculee"] - monthly["TVA_Deductible_Verifiee"]
            ).round(2)

            # ======================================================
            # 8) FORMAT FINAL
            # ======================================================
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
                    "year_month",
                    "HT Vente Déclarée",
                    "HT Vente Vérifiée",
                    "TVA Collectée",
                    "TVA Collectée Vérifiée",
                    "TVA Calculée",
                    "Ecart",
                    "HT Achat Déclarée",
                    "TVA Déductible",
                    "TVA Déductible Vérifiée",
                    "TVA DUE"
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



