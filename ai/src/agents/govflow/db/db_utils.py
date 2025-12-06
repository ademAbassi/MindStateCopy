from datetime import datetime, timezone
import json
import pandas as pd

from ai.src.data.db import get_db
from ai.src.agents.govflow.db.models import (
    Document,
    DocumentAnalysis,
    FiscalVente,
    FiscalAchat,
    FiscalISMensuel,
    FiscalISAnnuel,
    FiscalCrossMensuel,
)
from sqlalchemy import desc


def save_ventes_normalisees(document_id: int, df: pd.DataFrame):
    """
    Sauvegarde un DataFrame de ventes normalisées dans la table fiscal_ventes.
    Colonnes attendues : mois, facture, date, client, nif, ht, tva, ttc, year_month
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
                nif=str(row.get("nif") or ""),
                ht=row.get("ht") or 0,
                tva=row.get("tva") or 0,
                ttc=row.get("ttc") or 0,
                year_month=str(row.get("year_month") or ""),
            )
        )

    with next(get_db()) as db:
        db.bulk_insert_mappings(FiscalVente, records)
        db.commit()

def save_achats_normalises(document_id: int, df: pd.DataFrame):
    """
    Colonnes attendues : mois, facture, date, fournisseur, nif_fournisseur,
                         ht, tva, ttc, mode, date_str, year, month, year_month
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
                mois=str(row.get("mois") or ""),
                facture=str(row.get("facture") or ""),
                date=date_val,
                fournisseur=str(row.get("fournisseur") or ""),
                nif_fournisseur=str(row.get("nif_fournisseur") or ""),
                ht=row.get("ht") or 0,
                tva=row.get("tva") or 0,
                ttc=row.get("ttc") or 0,
                mode=str(row.get("mode") or ""),
                year_month=str(row.get("year_month") or ""),
            )
        )

    with next(get_db()) as db:
        db.bulk_insert_mappings(FiscalAchat, records)
        db.commit()

def save_is_mensuel(document_id: int, df_is: pd.DataFrame):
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

def save_is_annuel(document_id: int, df_yearly: pd.DataFrame):
    """
    Colonnes attendues :
    'Année',
    'HT Vente Déclarée',
    'HT Vente Vérifiée',
    'HT Achat Déclarée',
    'RNC',
    'reintegrations',
    'deductions',
    'RFI',
    'Taux IS',
    'IS Calculé',
    'IS Déclaré',
    'Écart IS',
    'IS dû',
    'Pénalités',
    'Majoration',
    'Total à payer'
    """
    if df_yearly is None or df_yearly.empty:
        return

    records = []
    for _, row in df_yearly.iterrows():
        records.append(
            dict(
                document_id=document_id,
                annee=int(row.get("Année") or 0),
                ht_vente_declaree=row.get("HT Vente Déclarée") or 0,
                ht_vente_verifiee=row.get("HT Vente Vérifiée") or 0,
                ht_achat_declaree=row.get("HT Achat Déclarée") or 0,
                rnc=row.get("RNC") or 0,
                reintegrations=row.get("reintegrations") or 0,
                deductions=row.get("deductions") or 0,
                rfi=row.get("RFI") or 0,
                taux_is=row.get("Taux IS") or 0,
                is_calcule=row.get("IS Calculé") or 0,
                is_declare=row.get("IS Déclaré") or 0,
                ecart_is=row.get("Écart IS") or 0,
                is_du=row.get("IS dû") or 0,
                penalites=row.get("Pénalités") or 0,
                majoration=row.get("Majoration") or 0,
                total_a_payer=row.get("Total à payer") or 0,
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
    """Save structured analysis."""
    with next(get_db()) as db:   
       
        analysis = DocumentAnalysis(
            document_id=document_id,
            type_document=analysis_data.get("type_document"),
            auteur=analysis_data.get("auteur"),
            date=analysis_data.get("date"),
            informations_cles=json.dumps(analysis_data.get("informations_cles")),
            resume=analysis_data.get("resume"),
            service_concerne=analysis_data.get("service_concerne"),
        )

        db.add(analysis)

        doc = db.get(Document, document_id)
        if doc:
            doc.status = "analyzed"

        db.commit()
        db.refresh(analysis) 

        print(f"Analyse sauvegardée pour le document {document_id}")
        return analysis  
        
def save_analysis_task(document_id: int, analysis_data: dict):
    with next(get_db()) as db:
        task = analysis_data.get("task", "")
        informations_cles = None
        if task == "key_information":
            # For 'key_information' task, save the entire 'result' as 'informations_cles'
            informations_cles = json.dumps(analysis_data.get("result", {})) 
            print(f"[DEBUG] Author: {informations_cles}")
        analysis = DocumentAnalysis(
            document_id=document_id,
            type_document=analysis_data.get("result", {}).get("type_document"),
            auteur=analysis_data.get("result", {}).get("author"),
            date=analysis_data.get("result", {}).get("date"),
            informations_cles=informations_cles,
            # resume=analysis_data.get("resume"),
            resume=analysis_data.get("result", {}).get("global_summary", ""),
            service_concerne=analysis_data.get("result", {}).get("relevant_department"),
        )
        db.add(analysis)
        doc = db.get(Document, document_id)
        if doc:
            doc.status = "analyzed"
        db.commit()
        db.refresh(analysis)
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
    
    
