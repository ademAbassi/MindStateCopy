# ai/src/agents/recruiter/db/models.py
from datetime import datetime, timezone
from ai.src.agents.recruiter.db import db


class JobDescription(db.Model):
    __tablename__ = "job_descriptions"

    id = db.Column(db.Integer, primary_key=True)
    file_path = db.Column(db.String, nullable=False)
    raw_text = db.Column(db.Text, nullable=False)
    category_specific = db.Column(db.String)
    category_global = db.Column(db.String)
    stack_principal = db.Column(db.String)
    competences_principales = db.Column(db.JSON)
    competences_peripheriques = db.Column(db.JSON)
    seniorite_souhaitee = db.Column(db.String)
    secteurs_cibles = db.Column(db.JSON)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    matches = db.relationship("Match", back_populates="job_description")


class CV(db.Model):
    __tablename__ = "cvs"

    id = db.Column(db.Integer, primary_key=True)
    file_path = db.Column(db.String, nullable=False)
    raw_text = db.Column(db.Text, nullable=False)
    category_specific = db.Column(db.String)
    category_global = db.Column(db.String)
    stack_principal = db.Column(db.String)
    competences_principales = db.Column(db.JSON)
    competences_peripheriques = db.Column(db.JSON)
    experiences_precedentes = db.Column(db.JSON)
    seniorite = db.Column(db.String)
    annee_experience = db.Column(db.Integer)
    secteur_experience = db.Column(db.JSON)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    matches = db.relationship("Match", back_populates="cv")


class Match(db.Model):
    __tablename__ = "matches"

    id = db.Column(db.Integer, primary_key=True)
    jd_id = db.Column(db.Integer, db.ForeignKey("job_descriptions.id"))
    cv_id = db.Column(db.Integer, db.ForeignKey("cvs.id"))
    category_match_score = db.Column(db.Float)
    passed_prefilter = db.Column(db.Boolean)
    matching_competences_principales = db.Column(db.Float)
    matching_competences_peripheriques = db.Column(db.Float)
    matching_competences_global = db.Column(db.Float)
    matching_seniorite = db.Column(db.Float)
    matching_secteur = db.Column(db.Float)
    score_global = db.Column(db.Float)
    recommendation = db.Column(db.String)
    commentaire = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    job_description = db.relationship("JobDescription", back_populates="matches")
    cv = db.relationship("CV", back_populates="matches")