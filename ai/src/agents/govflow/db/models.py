from sqlalchemy import Column, ForeignKey, Integer, String, Text, DateTime, Date, Numeric , func


from  ai.src.data.base import Base
from datetime import datetime, timezone

from sqlalchemy.orm import relationship

class Document(Base):
    __tablename__ = "documents"
    id = Column(Integer, primary_key=True)
    file_path = Column(String, nullable=False)
    raw_text = Column(Text, nullable=False)
    status = Column(String, default="pending")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

class DocumentAnalysis(Base):
    __tablename__ = "document_analysis"
    id = Column(Integer, primary_key=True)
    document_id = Column(Integer, ForeignKey("documents.id"))
    type_document = Column(String)
    auteur = Column(String)
    resume = Column(Text)
    service_concerne = Column(String)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

# ---------------------- VENTES NORMALISÉES ----------------------
class FiscalVente(Base):
    __tablename__ = "fiscal_ventes"

    id = Column(Integer, primary_key=True)
    document_id = Column(Integer, ForeignKey("documents.id"), index=True, nullable=False)
    
    facture = Column(String, nullable=True)
    date = Column(Date, nullable=True)
    client = Column(String, nullable=True)
    iu = Column(String, nullable=True)

    ht = Column(Numeric(18, 3), nullable=True)
    tva = Column(Numeric(18, 3), nullable=True)
    ttc = Column(Numeric(18, 3), nullable=True)
    year_month = Column(String, index=True, nullable=True)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ---------------------- ACHATS NORMALISÉS ----------------------
class FiscalAchat(Base):
    __tablename__ = "fiscal_achats"

    id = Column(Integer, primary_key=True)
    document_id = Column(Integer, ForeignKey("documents.id"), index=True, nullable=False)
    facture = Column(String, nullable=True)
    date = Column(Date, nullable=True)
    fournisseur = Column(String, nullable=True)
    iu = Column(String, nullable=True)
    ht = Column(Numeric(18, 3), nullable=True)
    tva = Column(Numeric(18, 3), nullable=True)
    ttc = Column(Numeric(18, 3), nullable=True)
    mode = Column(String, nullable=True)
    year_month = Column(String, index=True, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ---------------------- IS MENSUEL ----------------------
class FiscalISMensuel(Base):
    __tablename__ = "fiscal_is_mensuel"

    id = Column(Integer, primary_key=True)
    document_id = Column(Integer, ForeignKey("documents.id"), index=True, nullable=False)
    
    # Company identification
    iu = Column(String, index=True, nullable=True)
    company_name = Column(String, nullable=True)

    year_month = Column(String, index=True, nullable=False)

    ht_vente_declaree = Column(Numeric(18, 3), nullable=True)
    ht_vente_verifiee = Column(Numeric(18, 3), nullable=True)
    tva_collectee = Column(Numeric(18, 3), nullable=True)
    tva_collectee_verifiee = Column(Numeric(18, 3), nullable=True)
    tva_calculee = Column(Numeric(18, 3), nullable=True)
    ecart = Column(Numeric(18, 3), nullable=True)
    ht_achat_declaree = Column(Numeric(18, 3), nullable=True)
    tva_deductible = Column(Numeric(18, 3), nullable=True)
    tva_deductible_verifiee = Column(Numeric(18, 3), nullable=True)
    tva_due = Column(Numeric(18, 3), nullable=True)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ---------------------- IS ANNUEL ----------------------
class FiscalISAnnuel(Base):
    __tablename__ = "fiscal_is_annuel"

    id = Column(Integer, primary_key=True)
    document_id = Column(Integer, ForeignKey("documents.id"), index=True, nullable=False)
    
    # Company identification
    iu = Column(String, index=True, nullable=True)
    company_name = Column(String, nullable=True)

    annee = Column(Integer, index=True, nullable=False)

    ht_vente_declaree = Column(Numeric(18, 3), nullable=True)
    ht_vente_verifiee = Column(Numeric(18, 3), nullable=True)
    ht_achat_declaree = Column(Numeric(18, 3), nullable=True)

    rnc = Column(Numeric(18, 3), nullable=True)
    reintegrations = Column(Numeric(18, 3), nullable=True)
    deductions = Column(Numeric(18, 3), nullable=True)
    rfi = Column(Numeric(18, 3), nullable=True)
    taux_is = Column(Numeric(5, 3), nullable=True)

    is_calcule = Column(Numeric(18, 3), nullable=True)
    is_declare = Column(Numeric(18, 3), nullable=True)
    ecart_is = Column(Numeric(18, 3), nullable=True)
    is_du = Column(Numeric(18, 3), nullable=True)

    penalites = Column(Numeric(18, 3), nullable=True)
    majoration = Column(Numeric(18, 3), nullable=True)
    total_a_payer = Column(Numeric(18, 3), nullable=True)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ---------------------- CROSS GLOBAL (OPTIONNEL) ----------------------
class FiscalCrossMensuel(Base):
    __tablename__ = "fiscal_cross_mensuel"

    id = Column(Integer, primary_key=True)
    document_id = Column(Integer, ForeignKey("documents.id"), index=True, nullable=False)

    client = Column(String, nullable=True)
    fournisseur = Column(String, nullable=True)
    year_month = Column(String, index=True, nullable=True)

    ht_vente_mois = Column(Numeric(18, 3), nullable=True)
    tva_collectee = Column(Numeric(18, 3), nullable=True)
    factures_ventes = Column(Text, nullable=True)

    ht_achat_mois = Column(Numeric(18, 3), nullable=True)
    factures_achats = Column(Text, nullable=True)

    statut = Column(String, nullable=True)  # MATCH / NON MATCH / VENTE NON DÉCLARÉE etc.

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
class MinioFileLink(Base):
    __tablename__ = "minio_file_links"

    id = Column(Integer, primary_key=True)
    document_id = Column(Integer, ForeignKey("documents.id"), index=True, nullable=False)
    file_type = Column(String, nullable=False)  # Par exemple, "ventes", "achats", "mensuel", "annuel", etc.
    minio_url = Column(String, nullable=False)  # URL du fichier dans MinIO
    iu = Column(String, nullable=True)  # Added IU column
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    # Relation avec le document
    document = relationship("Document", backref="minio_file_links")

    def __repr__(self):
        return f"<MinioFileLink(document_id={self.document_id}, file_type={self.file_type}, minio_url={self.minio_url})>"
class CompanyIU(Base):
    __tablename__ = "company_iu"

    id = Column(Integer, primary_key=True)
    company_name = Column(String, nullable=False)
    iu = Column(String, nullable=False, unique=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ---------------------- GOVFLOW CHAT HISTORY ----------------------
class GovFlowHistory(Base):
    """
    Model for govflow conversation history table.
    
    This table is automatically created by SQLChatMessageHistory
    from LangChain when initializing the chat history.
    """
    __tablename__ = "govflow_history"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)  # For easy filtering by session
    message = Column(Text)  # JSON string containing LangChain message format
    user_id = Column(String(255), index=True, nullable=True)
    created_at = Column(
    DateTime(timezone=True),
    nullable=False,
    default=lambda: datetime.now(timezone.utc),  # Python side
    server_default=func.now(),                # DB side ✅
    index=True,
)