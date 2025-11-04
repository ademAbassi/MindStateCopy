# ai/src/agents/recruiter/db/models.py
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey, Boolean, JSON
from sqlalchemy.orm import relationship
from ai.src.agents.recruiter.db import Base

class JobDescription(Base):
    __tablename__ = "job_descriptions"

    id = Column(Integer, primary_key=True)
    file_path = Column(String, nullable=False)
    raw_text = Column(Text, nullable=False)
    category_specific = Column(String)
    category_global = Column(String)
    stack_principal = Column(String)
    competences_principales = Column(JSON)
    competences_peripheriques = Column(JSON)
    seniorite_souhaitee = Column(String)
    secteurs_cibles = Column(JSON)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    matches = relationship("Match", back_populates="job_description")


class CV(Base):
    __tablename__ = "cvs"

    id = Column(Integer, primary_key=True)
    file_path = Column(String, nullable=False)
    raw_text = Column(Text, nullable=False)
    category_specific = Column(String)
    category_global = Column(String)
    stack_principal = Column(String)
    competences_principales = Column(JSON)
    competences_peripheriques = Column(JSON)
    experiences_precedentes = Column(JSON)
    seniorite = Column(String)
    annee_experience = Column(Integer)
    secteur_experience = Column(JSON)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    matches = relationship("Match", back_populates="cv")


class Match(Base):
    __tablename__ = "matches"

    id = Column(Integer, primary_key=True)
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
    recommendation = Column(String)           # "Go" / "À challenger" / "Non pertinent"
    commentaire = Column(Text)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    job_description = relationship("JobDescription", back_populates="matches")
    cv = relationship("CV", back_populates="matches")
