from datetime import datetime, timezone
import json
import re
from typing import Optional
import unicodedata
import pandas as pd

from ai.src.data.db import get_db
from ai.src.agents.govflow.db.models import (
    CompanyIU,
    Document,
    DocumentAnalysis,
    FiscalVente,
    FiscalAchat,
    FiscalISMensuel,
    FiscalISAnnuel,
    FiscalCrossMensuel,
    MinioFileLink
)
from sqlalchemy import desc

import numpy as np
import math


def to_py_number(x):
    """
    Convertit x en float Python propre pour PostgreSQL.
    Gère : np.float64, NaN, None, "", "1 234,56", "1234.56", etc.
    """
    if x is None:
        return 0.0

    # numpy scalar -> python scalar
    if isinstance(x, np.generic):
        x = x.item()

    # NaN
    try:
        if isinstance(x, float) and math.isnan(x):
            return 0.0
    except Exception:
        pass

    # string nettoyage
    if isinstance(x, str):
        s = x.strip()
        if s == "":
            return 0.0
        # enlève espaces et remplace virgule FR par point
        s = s.replace(" ", "").replace("\u00A0", "")
        s = s.replace(",", ".")
        # garde seulement chiffres / points / signe
        s = re.sub(r"[^0-9\.\-+]", "", s)
        if s in ("", ".", "-", "+"):
            return 0.0
        x = s

    # fallback pandas
    try:
        return float(pd.to_numeric(x, errors="coerce") or 0.0)
    except Exception:
        return 0.0

def save_ventes_normalisees(document_id: int, df: pd.DataFrame):
    """
    Sauvegarde un DataFrame de ventes normalisées dans la table fiscal_ventes.
    Colonnes attendues : mois, facture, date, client, iu, ht, tva, ttc, year_month
    """
    if df is None or df.empty:
        return

    records = []
    for _, row in df.iterrows():
        date_val = row.get("date")
        if pd.notna(date_val):
            try:
                date_val = pd.to_datetime(date_val).date()
            except Exception:
                date_val = None
        else:
            date_val = None

        records.append(
            dict(
                document_id=document_id,
                facture=str(row.get("facture") or ""),
                date=date_val,
                client=str(row.get("client") or ""),
                iu=str(row.get("iu") or ""),
                ht=row.get("ht") or 0,
                tva=row.get("tva") or 0,
                ttc=row.get("ttc") or 0,
                year_month=str(row.get("year_month") or ""),
            )
        )

    with next(get_db()) as db:
        db.bulk_insert_mappings(FiscalVente, records)
        db.commit()

def save_minio_file_link(document_id: int, file_type: str, minio_url: str, iu: Optional[str] = None):
    with next(get_db()) as db:
        link = MinioFileLink(
            document_id=document_id,
            file_type=file_type,
            minio_url=minio_url,
            iu=iu,
            created_at=datetime.now(timezone.utc)
        )
        db.add(link)
        db.commit()
        db.refresh(link)
        print(f"[DB] Lien MinIO sauvegardé pour document {document_id}, type {file_type}")
        return link   

def update_minio_file_link_iu(document_id: int, file_type: str, iu: str) -> bool:
    """
    Met à jour l'IU d'un lien MinIO existant.
    Utilisé pour mettre à jour l'IU des fichiers VENTES après confirmation de la société.
    """
    with next(get_db()) as db:
        link = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type == file_type
        ).first()
        
        if link:
            link.iu = iu
            db.commit()
            print(f"[DB] IU mis à jour pour document {document_id}, type {file_type}: {iu}")
            return True
        else:
            print(f"[DB] Aucun lien trouvé pour document {document_id}, type {file_type}")
            return False

def save_achats_normalises(document_id: int, df: pd.DataFrame):
    if df is None or df.empty:
        return

    records = []
    for _, row in df.iterrows():
        date_val = row.get("date")
        if pd.notna(date_val):
            try:
                date_val = pd.to_datetime(date_val).date()
            except Exception:
                date_val = None
        else:
            date_val = None

        records.append(
            dict(
                document_id=document_id,
                mois=str(row.get("mois") or ""),
                facture=str(row.get("facture") or ""),
                date=date_val,
                fournisseur=str(row.get("fournisseur") or ""),
                iu=str(row.get("iu") or ""),
                ht=to_py_number(row.get("ht")),
                tva=to_py_number(row.get("tva")),
                ttc=to_py_number(row.get("ttc")),
                mode=str(row.get("mode") or ""),
                year_month=str(row.get("year_month") or ""),
            )
        )

    with next(get_db()) as db:
        db.bulk_insert_mappings(FiscalAchat, records)
        db.commit()

def save_is_mensuel(document_id: int, df_is: pd.DataFrame, iu: str = None, company_name: str = None):
    """
    Colonnes attendues (exactement celles du final_df) :
    'year_month',
    'HT Vente Déclarée',
    'HT Vente Vérifiée',
    'TVA Collectée',
    'TVA Collectée Vérifiée',
    'TVA Calculée',
    'Ecart',
    'HT Achat Déclarée',
    'TVA Déductible',
    'TVA Déductible Vérifiée',
    'TVA DUE'
    """
    if df_is is None or df_is.empty:
        return

    records = []
    for _, row in df_is.iterrows():
        records.append(
            dict(
                document_id=document_id,
                iu=iu,
                company_name=company_name,
                year_month=str(row.get("year_month") or ""),
                ht_vente_declaree=row.get("HT Vente Déclarée") or 0,
                ht_vente_verifiee=row.get("HT Vente Vérifiée") or 0,
                tva_collectee=row.get("TVA Collectée") or 0,
                tva_collectee_verifiee=row.get("TVA Collectée Vérifiée") or 0,
                tva_calculee=row.get("TVA Calculée") or 0,
                ecart=row.get("Ecart") or 0,
                ht_achat_declaree=row.get("HT Achat Déclarée") or 0,
                tva_deductible=row.get("TVA Déductible") or 0,
                tva_deductible_verifiee=row.get("TVA Déductible Vérifiée") or 0,
                tva_due=row.get("TVA DUE") or 0,
            )
        )

    with next(get_db()) as db:
        db.bulk_insert_mappings(FiscalISMensuel, records)
        db.commit()
        
        
def _norm(c: str) -> str:
    
    c = str(c).strip()
    c = unicodedata.normalize("NFKD", c).encode("ascii", "ignore").decode("ascii")
    c = c.lower()
    c = " ".join(c.split())
    return c


def save_is_annuel(document_id: int, df_yearly: pd.DataFrame, iu: str = None, company_name: str = None):
    if df_yearly is None or df_yearly.empty:
        return

    records = []
    for _, row in df_yearly.iterrows():
        records.append(
            dict(
                document_id=document_id,
                iu=iu,
                company_name=company_name,
                annee=int(row.get("Année") or 0),

                ht_vente_declaree=to_py_number(row.get("HT Vente Déclarée")),
                ht_vente_verifiee=to_py_number(row.get("HT Vente Vérifiée")),
                ht_achat_declaree=to_py_number(row.get("HT Achat Déclarée")),

                rnc=to_py_number(row.get("RNC")),
                reintegrations=to_py_number(row.get("reintegrations")),
                deductions=to_py_number(row.get("deductions")),
                rfi=to_py_number(row.get("RFI")),
                taux_is=to_py_number(row.get("Taux IS")),

                is_calcule=to_py_number(row.get("IS Calculé")),
                is_declare=to_py_number(row.get("IS Déclaré")),
                ecart_is=to_py_number(row.get("Écart IS")),
                is_du=to_py_number(row.get("IS dû")),

                penalites=to_py_number(row.get("Pénalités")),
                majoration=to_py_number(row.get("Majoration")),
                total_a_payer=to_py_number(row.get("Total à payer")),
            )
        )

    with next(get_db()) as db:
        db.bulk_insert_mappings(FiscalISAnnuel, records)
        db.commit()
        
def save_cross_mensuel(document_id: int, df_global: pd.DataFrame):
    """
    Colonnes attendues (build_cross_table_global) :
    'client', 'year_month', 'ht_vente_mois', 'tva_collectee',
    'factures_ventes', 'fournisseur', 'ht_achat_mois',
    'factures_achats', 'statut'
    """
    if df_global is None or df_global.empty:
        return

    records = []
    for _, row in df_global.iterrows():
        records.append(
            dict(
                document_id=document_id,
                client=str(row.get("client") or ""),
                fournisseur=str(row.get("fournisseur") or ""),
                year_month=str(row.get("year_month") or ""),
                ht_vente_mois=row.get("ht_vente_mois") or 0,
                tva_collectee=row.get("tva_collectee") or 0,
                factures_ventes=str(row.get("factures_ventes") or ""),
                ht_achat_mois=row.get("ht_achat_mois") or 0,
                factures_achats=str(row.get("factures_achats") or ""),
                statut=str(row.get("statut") or ""),
            )
        )

    with next(get_db()) as db:
        db.bulk_insert_mappings(FiscalCrossMensuel, records)
        db.commit()

def save_raw_document(file_path: str, raw_text: str):
    """Save raw document using shared DB session."""
    with next(get_db()) as db:  
        doc = Document(
            file_path=file_path,
            raw_text=raw_text,
            status="extracted",
            created_at=datetime.now(timezone.utc)
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
        return doc.id
    
def save_analysis(document_id: int, analysis_data: dict):
    with next(get_db()) as db:
        existing = (
            db.query(DocumentAnalysis)
            .filter(DocumentAnalysis.document_id == document_id)
            .first()
        )

        if existing:
            existing.type_document = analysis_data.get("type_document")
            existing.auteur = analysis_data.get("auteur")
            existing.resume = analysis_data.get("resume")
            existing.service_concerne = analysis_data.get("service_concerne")
            analysis = existing
        else:
            analysis = DocumentAnalysis(
                document_id=document_id,
                type_document=analysis_data.get("type_document"),
                auteur=analysis_data.get("auteur"),
                resume=analysis_data.get("resume"),
                service_concerne=analysis_data.get("service_concerne"),
            )
            db.add(analysis)

        doc = db.get(Document, document_id)
        if doc:
            doc.status = "analyzed"

        db.commit()
        db.refresh(analysis)
        print(f"[DB] Analyse sauvegardée (upsert) pour document {document_id}")
        return analysis




        
        
def get_document(document_id: int):
    """Retrieve a raw document by ID."""
    with next(get_db()) as db:
        return db.get(Document, document_id)


def get_analysis(document_id: int):
    """Retrieve the analysis row linked to a document."""
    with next(get_db()) as db:
        return (
            db.query(DocumentAnalysis)
            .filter(DocumentAnalysis.document_id == document_id)
            .first()
        )

def get_all_documents():
    """Retrieve all stored documents."""
    with next(get_db()) as db:
        docs = db.query(Document).all()
        return docs
    

    
def get_iu_for_document(document_id: int, file_type: str) -> Optional[str]:
    with next(get_db()) as db:
        link = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type == file_type
        ).first()
        return link.iu if link else None

def get_iu_for_minio_object(object_name: str) -> Optional[str]:
    with next(get_db()) as db:
        link = db.query(MinioFileLink).filter(
            MinioFileLink.minio_url.like(f"%/{object_name}")
        ).first()
        return link.iu if link else None

def get_achats_minio_url_by_iu(iu: str) -> Optional[str]:
    """
    Récupère l'URL MinIO d'un fichier ACHATS en fonction de l'IU.
    Cherche d'abord 'achats_normalized', puis 'achats' si non trouvé.
    """
    with next(get_db()) as db:
        # Chercher d'abord le fichier ACHATS normalisé
        link = db.query(MinioFileLink).filter(
            MinioFileLink.iu == iu,
            MinioFileLink.file_type == "achats_normalized"
        ).first()
        
        if link:
            return link.minio_url
        
        # Sinon chercher achats non-normalisé
        link = db.query(MinioFileLink).filter(
            MinioFileLink.iu == iu,
            MinioFileLink.file_type == "achats"
        ).first()
        
        return link.minio_url if link else None

def get_minio_url_for_document(document_id: int) -> Optional[str]:
    """Récupère l'URL MinIO pour un document donné."""
    with next(get_db()) as db:
        link = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id
        ).first()
        return link.minio_url if link else None

def get_ventes_minio_url_for_document(document_id: int) -> Optional[str]:
    """
    Récupère l'URL MinIO du fichier VENTES normalisé pour un document donné.
    Cherche d'abord le type 'ventes', puis 'ventes_normalized' si non trouvé.
    """
    with next(get_db()) as db:
        # Chercher d'abord le fichier VENTES
        link = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type == "ventes"
        ).first()
        
        if link:
            return link.minio_url
        
        # Sinon chercher ventes_normalized
        link = db.query(MinioFileLink).filter(
            MinioFileLink.document_id == document_id,
            MinioFileLink.file_type == "ventes_normalized"
        ).first()
        
        return link.minio_url if link else None

def get_document_id_for_ventes_by_iu(iu: str) -> Optional[int]:
    """
    Récupère le document_id d'un fichier VENTES en fonction de l'IU.
    Cherche dans les liens MinIO pour les types 'ventes' ou 'ventes_normalized'.
    """
    with next(get_db()) as db:
        # Chercher d'abord dans les fichiers VENTES
        link = db.query(MinioFileLink).filter(
            MinioFileLink.iu == iu,
            MinioFileLink.file_type == "ventes"
        ).first()
        
        if link:
            return link.document_id
        
        # Sinon chercher dans ventes_normalized
        link = db.query(MinioFileLink).filter(
            MinioFileLink.iu == iu,
            MinioFileLink.file_type == "ventes_normalized"
        ).first()
        
        return link.document_id if link else None

def load_company_iu_mapping():
    with next(get_db()) as db:
        records = db.query(CompanyIU).all()
        return {rec.company_name: rec.iu for rec in records}

def is_company_iu_table_empty() -> bool:
    """
    Check if the company_iu table has any entries.
    Returns True if the table is empty, False otherwise.
    """
    with next(get_db()) as db:
        count = db.query(CompanyIU).count()
        return count == 0
    


from difflib import SequenceMatcher

def find_closest_company_matches(partial_name: str, limit: int = 3) -> list:
    """
    Trouve les sociétés les plus proches dans la base company_iu
    en utilisant la similarité de chaînes.
    """
    with next(get_db()) as db:
        all_companies = db.query(CompanyIU).all()
        
        if not all_companies:
            return []
        
        # Normaliser le nom partiel
        partial_normalized = _normalize_company_name(partial_name)
        
        # Calculer les scores de similarité
        matches = []
        for company in all_companies:
            company_normalized = _normalize_company_name(company.company_name)
            ratio = SequenceMatcher(None, partial_normalized, company_normalized).ratio()
            matches.append({
                "company_name": company.company_name,
                "iu": company.iu,
                "similarity": ratio
            })
        
        # Trier par similarité décroissante
        matches.sort(key=lambda x: x["similarity"], reverse=True)
        
        return matches[:limit]

def _normalize_company_name(name: str) -> str:
    """
    Normalise un nom de société pour la comparaison.
    """
    import unicodedata
    import re
    
    # Convertir en minuscules
    name = name.lower()
    
    # Supprimer les accents
    name = ''.join(
        c for c in unicodedata.normalize('NFD', name)
        if unicodedata.category(c) != 'Mn'
    )
    
    # Supprimer les caractères spéciaux et espaces multiples
    name = re.sub(r'[^a-z0-9\s]', '', name)
    name = re.sub(r'\s+', ' ', name).strip()
    
    return name

def save_temporary_company_iu(company_name: str, iu: str):
    """
    Sauvegarde temporairement un IU fourni par l'utilisateur.
    Peut être utilisé pour des cas ponctuels sans polluer la table principale.
    """
    with next(get_db()) as db:
        # Vérifier si existe déjà
        existing = db.query(CompanyIU).filter(
            CompanyIU.iu == iu
        ).first()
        
        if existing:
            return existing
        
        # Créer nouvelle entrée
        new_company = CompanyIU(
            company_name=company_name,
            iu=iu,
            created_at=datetime.now(timezone.utc)
        )
        db.add(new_company)
        db.commit()
        db.refresh(new_company)
        return new_company

def get_company_name_by_iu(iu: str) -> Optional[str]:
    """
    Récupère le nom de la société depuis la table company_iu à partir de l'IU.
    Retourne None si l'IU n'est pas trouvé.
    """
    if not iu:
        return None
        
    with next(get_db()) as db:
        company = db.query(CompanyIU).filter(CompanyIU.iu == iu).first()
        return company.company_name if company else None


def load_ventes_from_db(document_id: int) -> Optional[pd.DataFrame]:
    """
    Charge les ventes normalisées depuis la base de données pour un document donné.
    
    Args:
        document_id: ID du document à récupérer
        
    Returns:
        DataFrame avec les colonnes: facture, date, client, iu, ht, tva, ttc, year_month
        ou None si aucune donnée trouvée
    """
    with next(get_db()) as db:
        ventes = db.query(FiscalVente).filter(
            FiscalVente.document_id == document_id
        ).all()
        
        if not ventes:
            return None
        
    
        records = []
        for v in ventes:
            records.append({
                "facture": v.facture,
                "date": v.date,
                "client": v.client,
                "iu": v.iu,
                "ht": float(v.ht) if v.ht else 0.0,
                "tva": float(v.tva) if v.tva else 0.0,
                "ttc": float(v.ttc) if v.ttc else 0.0,
                "year_month": v.year_month
            })
        
        # Créer DataFrame
        df = pd.DataFrame(records)
        
        # Assurer que les colonnes sont dans le bon ordre
        columns_order = ["facture", "date", "client", "iu", "ht", "tva", "ttc", "year_month"]
        existing_cols = [col for col in columns_order if col in df.columns]
        df = df[existing_cols]
        
        return df


def recreate_ventes_file_from_db(document_id: int, output_path: str) -> bool:
    """
    Recrée un fichier Excel VENTES depuis les données en base de données.
    
    Args:
        document_id: ID du document
        output_path: Chemin où sauvegarder le fichier Excel
        
    Returns:
        True si le fichier a été créé avec succès, False sinon
    """
    df = load_ventes_from_db(document_id)
    
    if df is None or df.empty:
        return False
    
    try:
        # Créer le fichier Excel
        df.to_excel(output_path, index=False)
        return True
    except Exception as e:
        print(f"[ERROR] Failed to create Excel file: {e}")
        return False


def restore_last_tax_control_result(session_id: str) -> tuple:
    """
    Restore the last tax control result from govflow_history table.
    
    This allows email sending to work even after server restart by reading
    the last successful tax_control_task result from the session history.
    
    Args:
        session_id: The session ID to restore from
        
    Returns:
        Tuple of (last_tax_control_result, last_company_name, last_tax_control_report)
        All values will be None if no tax control result is found.
    """
    from sqlalchemy import text
    
    last_tax_control_result = None
    last_company_name = None
    last_tax_control_report = None
    
    try:
        with next(get_db()) as db:
            # Query the most recent AI message that contains tax_control_task
            sql = text("""
                SELECT message 
                FROM govflow_history 
                WHERE session_id = :sid 
                  AND message::jsonb ->> 'type' = 'ai'
                ORDER BY id DESC
            """)
            rows = db.execute(sql, {"sid": session_id}).fetchall()
            
            for (raw_msg,) in rows:
                try:
                    if isinstance(raw_msg, str):
                        msg = json.loads(raw_msg)
                    else:
                        msg = raw_msg
                    
                    data = msg.get("data", {}) or {}
                    content = data.get("content", "")
                    
                    # Try to parse content as JSON (it contains the task result)
                    if isinstance(content, str):
                        try:
                            content_parsed = json.loads(content)
                        except:
                            continue
                    else:
                        content_parsed = content
                    
                    # Check if this is a tax_control_task result
                    if isinstance(content_parsed, dict) and content_parsed.get("task") == "tax_control_task":
                        raw = content_parsed.get("raw", {})
                        
                        if raw and raw.get("status") == "success":
                            last_tax_control_result = raw
                            last_company_name = raw.get("company_name")
                            last_tax_control_report = content_parsed.get("result")
                            
                            print(f"[RESTORE] Found tax control result for company: {last_company_name}")
                            break
                            
                except Exception as e:
                    print(f"[RESTORE] Error parsing message: {e}")
                    continue
                    
    except Exception as e:
        print(f"[RESTORE] Database error: {e}")
    
    return last_tax_control_result, last_company_name, last_tax_control_report