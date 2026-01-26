# ai/src/agents/tuneps_agent/db/models.py
"""
SQLAlchemy models for TUNEPS tender data storage.
"""
from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, Boolean, Float
from uuid import uuid4

from ai.src.data.base import Base


class TimestampMixin:
    """Mixin for created_at and updated_at timestamps."""
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Tender(Base, TimestampMixin):
    """
    Model for storing scraped TUNEPS tenders.
    
    Fields populated from:
    - List page: reference, title, organization, publication_date, deadline, url
    - Detail page: All other fields
    """
    __tablename__ = "tuneps_tenders"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    
    # Tender identification (from list page)
    reference = Column(String, unique=True, nullable=False, index=True)  # N° A.O
    title = Column(String, nullable=False)  # Objet A.O
    
    # Organization info (from list page)
    organization = Column(String, index=True)  # Acheteur public / Nom acheteur public
    
    # Classification (from detail page)
    category = Column(String, index=True)  # Type (e.g., "Appel d'offres national")
    subcategory = Column(String)  # Type de commande (e.g., "Fournitures de bureau")
    
    # Dates
    publication_date = Column(DateTime, index=True)  # Date Publication (list page)
    deadline = Column(DateTime, index=True)  # Dernier Délai réception offres
    opening_date = Column(DateTime)  # Date heure ouverture offres
    submission_start_date = Column(DateTime)  # Date heure commencement envoi offres
    
    # Currency
    currency = Column(String, default="TND")
    
    # Documents (from detail page - Cahier des charges section)
    documents_required = Column(Text)  # List of PDF document names
    
    # Source info
    url = Column(String)  # Link to detail page
    raw_content = Column(Text)  # Full scraped text for RAG
    
    # Status flags
    status = Column(String, default="active")  # active, closed, cancelled
    indexed = Column(Boolean, default=False)  # Flag for RAG indexing
    
    # Location (from detail page)
    region = Column(String)  # Lieu douverture offres (e.g., "SFAX")
    
    # ============ NEW FIELDS FOR PROFILE MATCHING ============
    
    # Tender process info
    mode_passation = Column(String)  # "Appel d'offres ouvert", etc.
    source_financement = Column(String)  # "Budget", etc.
    nature_prix = Column(String)  # "Marché à prix unitaire", etc.
    
    # Flags
    marche_cadre = Column(Boolean)  # Marché cadre (Oui/Non)
    possibilite_groupement = Column(Boolean)  # Possibilité groupement (Oui/Non)
    
    # Validity and evaluation
    duree_validite = Column(Integer)  # Durée validité offre (days)
    methodologie_evaluation = Column(String)  # "Moins disant", etc.
    
    # Costs and guarantees
    prix_cahier_charges = Column(Float)  # Prix cahier charges
    type_cautionnement = Column(String)  # Type cautionnement provisoire
    
    # Contact info
    responsable = Column(String)  # Responsable
    adresse_reception = Column(String)  # Adresse réception offres
    
    # Product classification
    classification_produit = Column(String)  # ID classification produit
    
    # Total cautionnement (sum of all lots)
    total_cautionnement = Column(Float)  # Total cautionnement provisoire amount
    total_cautionnement_currency = Column(String, default="TND")
    
    # Number of lots
    nombre_lots = Column(Integer)  # Number of lots/articles


class TenderLot(Base, TimestampMixin):
    """
    Model for storing tender lot/article information.
    
    Extracted from "Informations par lot ou article" section on detail page.
    """
    __tablename__ = "tuneps_tender_lots"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    tender_reference = Column(String, index=True, nullable=False)
    
    # Lot identification
    lot_number = Column(Integer)  # N° Lot/Article
    objet = Column(Text)  # Objet (description)
    
    # Evaluation and guarantee type
    type_evaluation = Column(String)  # "Lot", "Offre", etc.
    type_cautionnement = Column(String)  # "Lot", "Offre", etc.
    
    # Cautionnement provisoire amount
    cautionnement_amount = Column(Float)  # Amount (e.g., 1000000.0)
    cautionnement_currency = Column(String, default="TND")  # Currency


class TenderDocument(Base, TimestampMixin):
    """
    Model for storing tender-related documents (cahier des charges, etc.)
    """
    __tablename__ = "tuneps_tender_documents"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    tender_reference = Column(String, index=True, nullable=False)
    
    document_name = Column(String, nullable=False)
    document_type = Column(String)  # cahier_charges, avis, addendum, etc.
    document_url = Column(String)
    minio_path = Column(String)  # Path if downloaded to MinIO
    
    file_size = Column(Integer)
    indexed = Column(Boolean, default=False)


class ScrapingLog(Base):
    """
    Model for tracking scraping runs.
    """
    __tablename__ = "tuneps_scraping_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    
    started_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime)
    
    status = Column(String, default="running")  # running, completed, failed
    pages_scraped = Column(Integer, default=0)
    tenders_found = Column(Integer, default=0)
    tenders_new = Column(Integer, default=0)
    tenders_updated = Column(Integer, default=0)
    
    error_message = Column(Text)


class TunepsHistory(Base):
    """
    Model for TUNEPS agent conversation history.
    This table is automatically created by SQLChatMessageHistory.
    """
    __tablename__ = "tuneps_history"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)
    message = Column(Text)
