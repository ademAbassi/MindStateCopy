# ai/src/agents/recruiter/db/models.py
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey, Boolean, JSON, UniqueConstraint
from sqlalchemy.orm import relationship
from ai.src.data.base import Base

class JobDescription(Base):
    __tablename__ = "job_descriptions"

    id = Column(Integer, primary_key=True)
    resource_id = Column(String, unique=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, nullable=False, index=True)  # multi-tenant owner
    file_path = Column(String, nullable=False)
    raw_text = Column(Text, nullable=False)
    analysis_json = Column(JSON, nullable=True)
    category_specific = Column(String)
    category_global = Column(String)
    stack_principal = Column(String)
    competences_principales = Column(JSON)
    competences_peripheriques = Column(JSON)
    seniorite_souhaitee = Column(String)
    secteurs_cibles = Column(JSON)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    matches = relationship("Match", back_populates="job_description", cascade="all, delete-orphan")


class CV(Base):
    __tablename__ = "cvs"

    id = Column(Integer, primary_key=True)
    resource_id = Column(String, unique=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, nullable=False, index=True)  # multi-tenant owner
    email = Column(String, nullable=True)  # Candidate email for duplicate detection
    name = Column(String, nullable=True)   # Candidate full name
    phone = Column(String, nullable=True)  # Candidate phone number
    file_path = Column(String, nullable=True)
    raw_text = Column(Text, nullable=False)
    analysis_json = Column(JSON, nullable=True)
    category_specific = Column(String)
    category_global = Column(String)
    stack_principal = Column(String)
    competences_principales = Column(JSON)
    competences_peripheriques = Column(JSON)
    experiences_precedentes = Column(JSON)
    seniorite = Column(String)
    annee_experience = Column(Integer)
    secteur_experience = Column(JSON)
    langues = Column(JSON)                          # list of languages
    diplomes_formations_certificats = Column(JSON)  # degrees/certs
    fraicheur_competences = Column(String)          # freshness summary

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    matches = relationship("Match", back_populates="cv", cascade="all, delete-orphan")


class Match(Base):
    __tablename__ = "matches"
    __table_args__ = (UniqueConstraint("jd_id", "cv_id", name="uq_jd_cv_pair"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(String, nullable=False, index=True)  # multi-tenant owner
    jd_id = Column(Integer, ForeignKey("job_descriptions.id"), nullable=False)
    cv_id = Column(Integer, ForeignKey("cvs.id"), nullable=False)
    category_match_score = Column(Float)      # 0.0 to 1.0
    passed_prefilter = Column(Boolean)        # True if >= 0.5
    matching_competences_principales = Column(Float)
    matching_competences_peripheriques = Column(Float)
    matching_competences_global = Column(Float)
    matching_seniorite = Column(Float)
    matching_secteur = Column(Float)
    score_global = Column(Float)
    categorie_specifique_candidat = Column(String)

    # equation details
    equation_calcul_categorie = Column(Text)
    equation_calcul_competences_principales = Column(Text)
    equation_calcul_competences_peripheriques = Column(Text)
    equation_calcul_competences = Column(Text)
    equation_calcul_seniorite = Column(Text)
    equation_calcul_secteur = Column(Text)
    equation_calcul_score_global = Column(Text)

    recommendation = Column(String)           # "Go" / "À challenger" / "Non pertinent"
    commentaire = Column(Text)
    argumentaire_json = Column(JSON)

    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    job_description = relationship("JobDescription", back_populates="matches")
    cv = relationship("CV", back_populates="matches")
