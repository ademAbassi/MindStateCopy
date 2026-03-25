"""
CRM Agent — SQLAlchemy DB Model.
Table locale (base MindState, pas Odoo) pour stocker les scores d'importance des deals.
Pattern identique a insight_agent/db/models.py.
"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, DateTime, Text, Boolean, func

from ai.src.data.db import Base


class CrmDealScore(Base):
    """
    Score d'importance calcule pour chaque deal/lead Odoo CRM.

    Equation appliquee :
        Score = S_montant(30) + S_probabilite(25) + S_urgence(20) + S_stagnation(15) + S_priorite(10)
        P(important) = Score / 100   (probabilite entre 0 et 1)
        Seuil d'importance : Score >= 50 → deal important
    """
    __tablename__ = "crm_deal_scores"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))

    # ── Identifiants Odoo ──────────────────────────────────────────────────────
    odoo_deal_id = Column(Integer, nullable=False, index=True)
    deal_name = Column(String(500), nullable=True)
    client_name = Column(String(500), nullable=True)
    commercial = Column(String(255), nullable=True)

    # ── Equation : scores par critere ─────────────────────────────────────────
    score_montant = Column(Float, default=0.0)        # 0-30 pts  (poids 30%)
    score_probabilite = Column(Float, default=0.0)    # 0-25 pts  (poids 25%)
    score_urgence = Column(Float, default=0.0)        # 0-20 pts  (poids 20%)
    score_stagnation = Column(Float, default=0.0)     # 0-15 pts  (poids 15%)
    score_priorite = Column(Float, default=0.0)       # 0-10 pts  (poids 10%)

    # ── Resultat final ────────────────────────────────────────────────────────
    score_total = Column(Float, nullable=False)           # 0-100
    p_importance = Column(Float, nullable=False)          # score/100 → 0.0 a 1.0
    est_important = Column(Boolean, nullable=False)       # score >= 50
    classification = Column(String(50), nullable=False)   # CRITIQUE/IMPORTANT/MODERE/FAIBLE
    action_recommandee = Column(Text, nullable=True)
    actions_json = Column(Text, nullable=True)             # JSON: liste des actions concrètes
    inputs_json = Column(Text, nullable=True)              # JSON: features bruts utilisés pour le scoring

    # ── Contexte du deal au moment du calcul ─────────────────────────────────
    expected_revenue = Column(Float, nullable=True)
    probability_odoo = Column(Float, nullable=True)       # Probabilite dans Odoo (0-100)
    stage_name = Column(String(255), nullable=True)
    jours_restants = Column(Integer, nullable=True)       # Jours avant deadline
    jours_inactif = Column(Integer, nullable=True)        # Jours sans activite

    # ── Timestamps ────────────────────────────────────────────────────────────
    evaluated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
    )
    evaluated_by_session = Column(String(255), nullable=True)  # session_id agent


class CrmAgentHistory(Base):
    """
    Historique de conversation du CRM Agent.
    Contient user_id pour identifier l'utilisateur et created_at pour le timestamp.
    """
    __tablename__ = "crm_agent_history"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Text, index=True)
    message = Column(Text)
    user_id = Column(String(255), index=True, nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        index=True,
    )
