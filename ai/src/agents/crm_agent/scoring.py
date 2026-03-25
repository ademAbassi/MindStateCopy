# ai/src/agents/crm_agent/scoring.py
"""
Moteur de scoring CRM — Équation d'importance d'un deal.

Les 4 sous-scores sont calculés par des FONCTIONS INDÉPENDANTES
qui n'utilisent PAS les champs Odoo prédéfinis :
    ❌ probability   → remplacé par S_probabilite()  (progression pipeline + interactions)
    ❌ date_deadline → remplacé par S_urgence()       (âge deal + vitesse progression)
    ❌ write_date    → remplacé par S_stagnation()    (ratio activité / âge)
    ❌ priority      → remplacé par S_priorite()      (complétude dossier client)
    ✅ expected_revenue → S_montant()                 (objectif, gardé)

ÉQUATION FINALE :
    Score = S_montant(30) + S_probabilite(25) + S_urgence(20) + S_stagnation(15) + S_priorite(10)
    P(important) = Score / 100
    est_important = Score >= 50
"""
from datetime import datetime
from typing import Dict, List

from .config import DEAL_REVENUE_SEUIL, DEAL_CRITICAL_THRESHOLD, DEAL_IMPORTANT_THRESHOLD, DEAL_MODERATE_THRESHOLD


# ══════════════════════════════════════════════════════════════════════════════
#  SOUS-SCORE 1 : S_montant (0-30 pts)  — Objectif, basé sur le montant brut
# ══════════════════════════════════════════════════════════════════════════════

def compute_S_montant(expected_revenue: float) -> float:
    """
    Score basé sur le montant attendu du deal.
    Formule : min(30, (revenue / seuil) × 30)

    Plus la valeur du deal est proche ou supérieure au seuil configuré,
    plus le score est élevé.
    """
    if expected_revenue <= 0:
        return 0.0
    return min(30.0, round((expected_revenue / DEAL_REVENUE_SEUIL) * 30, 2))


# ══════════════════════════════════════════════════════════════════════════════
#  SOUS-SCORE 2 : S_probabilite (0-25 pts)  — Indépendant du champ Odoo
#  Basé sur : position dans le pipeline + nombre d'interactions (messages/activités)
# ══════════════════════════════════════════════════════════════════════════════

def compute_S_probabilite(
    stage_sequence: int,
    stage_count_total: int,
    nb_messages: int,
    nb_activities: int,
) -> float:
    """
    Estime la probabilité de closing à partir de signaux objectifs.
    N'utilise PAS le champ `probability` d'Odoo.

    Formule :
        ratio_pipeline = stage_sequence / max(stage_count_total, 1)
        score_pipeline = ratio_pipeline × 15           → 0-15 pts
        score_interactions = min(10, (messages + activités) / 3)  → 0-10 pts
        S_probabilite = score_pipeline + score_interactions

    Logique :
        - Plus l'étape est avancée dans le pipeline → deal proche de la signature
        - Plus il y a d'interactions → plus le deal est actif et avancé
    """
    ratio_pipeline = stage_sequence / max(stage_count_total, 1)
    score_pipeline = round(ratio_pipeline * 15, 2)

    total_interactions = (nb_messages or 0) + (nb_activities or 0)
    score_interactions = min(10.0, round(total_interactions / 3, 2))

    return round(min(25.0, score_pipeline + score_interactions), 2)


# ══════════════════════════════════════════════════════════════════════════════
#  SOUS-SCORE 3 : S_urgence (0-20 pts)  — Indépendant du champ date_deadline
#  Basé sur : âge du deal (create_date) + lenteur de progression
# ══════════════════════════════════════════════════════════════════════════════

def compute_S_urgence(
    deal_age_days: int,
    stage_sequence: int,
    stage_count_total: int,
) -> float:
    """
    Mesure l'urgence intrinsèque du deal.
    N'utilise PAS le champ `date_deadline` d'Odoo.

    Formule :
        ratio_avancement = stage_sequence / max(stage_count_total, 1)  (0→1)
        urgence_age = f(deal_age_days)   → score brut d'âge
        penalite_stagnation = (1 - ratio_avancement) × urgence_age × 0.5
        S_urgence = urgence_age + penalite_stagnation   capped at 20

    Logique :
        - Un deal vieux (> 90 jours) est urgent car il risque d'être perdu
        - Si ce vieux deal est encore en début de pipeline → encore plus urgent
        - Un deal récent ou très avancé dans le pipeline → moins urgent
    """
    # Score d'âge brut
    if deal_age_days > 180:
        urgence_age = 18.0
    elif deal_age_days > 90:
        urgence_age = 14.0
    elif deal_age_days > 60:
        urgence_age = 10.0
    elif deal_age_days > 30:
        urgence_age = 7.0
    elif deal_age_days > 14:
        urgence_age = 4.0
    else:
        urgence_age = 1.0

    # Pénalité : vieux + peu avancé = encore plus urgent
    ratio_avancement = stage_sequence / max(stage_count_total, 1)
    penalite = round((1 - ratio_avancement) * urgence_age * 0.5, 2)

    return round(min(20.0, urgence_age + penalite), 2)


# ══════════════════════════════════════════════════════════════════════════════
#  SOUS-SCORE 4 : S_stagnation (0-15 pts)  — Indépendant du champ write_date
#  Basé sur : ratio activités réalisées / âge du deal
# ══════════════════════════════════════════════════════════════════════════════

def compute_S_stagnation(
    deal_age_days: int,
    nb_messages: int,
    nb_activities: int,
    nb_activities_done: int,
) -> float:
    """
    Détecte la stagnation d'un deal à partir de la densité des interactions.
    N'utilise PAS le champ `write_date` d'Odoo.

    Formule :
        total_interactions = nb_messages + nb_activities + nb_activities_done
        interactions_par_semaine = total_interactions / max(deal_age_days / 7, 1)

        Si interactions/semaine < 0.5  → très stagnant (score élevé)
        Si interactions/semaine < 1    → stagnant (score moyen)
        Si interactions/semaine < 2    → peu actif (score faible)
        Si interactions/semaine >= 2   → actif (score minimal)

    Logique :
        Un deal avec peu d'interactions par rapport à son âge stagne.
        Score élevé = deal stagnant = risque de perte = priorité d'action.
    """
    total_interactions = (nb_messages or 0) + (nb_activities or 0) + (nb_activities_done or 0)
    semaines = max(deal_age_days / 7, 1)
    interactions_par_semaine = total_interactions / semaines

    if interactions_par_semaine < 0.5:
        return 15.0   # Très stagnant
    elif interactions_par_semaine < 1.0:
        return 10.0   # Stagnant
    elif interactions_par_semaine < 2.0:
        return 5.0    # Peu actif
    else:
        return 0.0    # Actif


# ══════════════════════════════════════════════════════════════════════════════
#  SOUS-SCORE 5 : S_priorite (0-10 pts)  — Indépendant du champ priority Odoo
#  Basé sur : complétude du dossier client uniquement
# ══════════════════════════════════════════════════════════════════════════════

def compute_S_priorite(
    has_email: bool,
    has_phone: bool,
    has_description: bool,
) -> float:
    """
    Évalue la priorité du deal via la complétude du dossier client.
    N'utilise PAS le champ `priority` d'Odoo (étoiles 0-3).
    N'utilise PAS expected_revenue (déjà pris en compte dans S_montant).

    Formule :
        score_completude = has_email(4) + has_phone(3) + has_description(3)  → 0-10 pts

    Logique :
        - Un dossier complet (email + tél + notes) montre un engagement réel
        - Sans coordonnées, impossible de relancer le client → priorité basse
        - has_email vaut le plus car c'est le canal principal de suivi
    """
    score_completude = (
        (4.0 if has_email else 0.0)
        + (3.0 if has_phone else 0.0)
        + (3.0 if has_description else 0.0)
    )

    return round(min(10.0, score_completude), 2)


# ══════════════════════════════════════════════════════════════════════════════
#  FONCTION PRINCIPALE : score_deal()  via contexte de scoring
# ══════════════════════════════════════════════════════════════════════════════

def score_deal_from_context(ctx: Dict) -> Dict:
    """
    Calcule le score d'importance complet d'un deal à partir du contexte de scoring.
    Le contexte est fourni par fetch_deal_scoring_context() dans odoo_db.py.

    Aucun champ Odoo prédéfini (probability, date_deadline, write_date, priority)
    n'est utilisé — tout est calculé par les fonctions indépendantes.

    Returns: dict complet avec scores, classification, P(important), action.
    """
    revenue = float(ctx.get("expected_revenue") or 0)
    stage_seq = int(ctx.get("stage_sequence") or 0)
    stage_total = int(ctx.get("stage_count_total") or 1)
    nb_msg = int(ctx.get("nb_messages") or 0)
    nb_act = int(ctx.get("nb_activities") or 0)
    nb_act_done = int(ctx.get("nb_activities_done") or 0)
    age_days = int(ctx.get("deal_age_days") or 0)
    has_email = bool(ctx.get("has_email", False))
    has_phone = bool(ctx.get("has_phone", False))
    has_desc = bool(ctx.get("has_description", False))

    # Calcul des 5 sous-scores via fonctions indépendantes
    s_montant = compute_S_montant(revenue)
    s_probabilite = compute_S_probabilite(stage_seq, stage_total, nb_msg, nb_act)
    s_urgence = compute_S_urgence(age_days, stage_seq, stage_total)
    s_stagnation = compute_S_stagnation(age_days, nb_msg, nb_act, nb_act_done)
    s_priorite = compute_S_priorite(has_email, has_phone, has_desc)

    score_total = round(s_montant + s_probabilite + s_urgence + s_stagnation + s_priorite, 2)
    p_importance = round(score_total / 100, 4)
    est_important = score_total >= 50

    # Classification
    if score_total >= DEAL_CRITICAL_THRESHOLD:
        classification = "CRITIQUE"
    elif score_total >= DEAL_IMPORTANT_THRESHOLD:
        classification = "IMPORTANT"
    elif score_total >= DEAL_MODERATE_THRESHOLD:
        classification = "MODERE"
    else:
        classification = "FAIBLE"

    # ── Actions concrètes basées sur le contexte du deal ──
    actions = []

    # 1. Stagnation → relancer
    if s_stagnation >= 10:
        if has_phone:
            actions.append(" Appeler le client — deal inactif depuis trop longtemps")
        elif has_email:
            actions.append(" Envoyer un email de relance — aucune interaction récente")
        else:
            actions.append(" Trouver les coordonnées du client et le relancer")
    elif s_stagnation >= 5:
        actions.append(" Relancer le client — activité insuffisante sur ce deal")

    # 2. Position dans le pipeline → adapter l'action
    progress = stage_seq / stage_total if stage_total > 0 else 0
    if progress <= 0.25 and age_days > 14:
        actions.append(" Planifier un premier RDV — deal en phase initiale depuis trop longtemps")
    elif 0.25 < progress <= 0.5:
        actions.append(" Envoyer une proposition commerciale — deal prêt à avancer")
    elif 0.5 < progress <= 0.75:
        actions.append(" Négocier les conditions et préparer la clôture")
    elif progress > 0.75:
        actions.append(" Finaliser le contrat — deal proche de la signature")

    # 3. Montant élevé sans interaction
    if revenue >= float(DEAL_REVENUE_SEUIL) and nb_msg == 0:
        actions.append(f" Deal à {revenue:,.0f} TND sans message — contacter en priorité")

    # 4. Informations manquantes
    missing = []
    if not has_email:
        missing.append("email")
    if not has_phone:
        missing.append("téléphone")
    if not has_desc:
        missing.append("description")
    if missing:
        actions.append(f" Compléter la fiche client : {', '.join(missing)} manquant(s)")

    # 5. Aucune activité planifiée
    if nb_act == 0:
        actions.append("Créer une activité de suivi dans Odoo")

    # Fallback si aucune action détectée
    if not actions:
        if classification == "CRITIQUE":
            actions.append("Traiter ce deal en priorité absolue aujourd'hui")
        elif classification == "IMPORTANT":
            actions.append(" À traiter aujourd'hui")
        elif classification == "MODERE":
            actions.append(" À surveiller cette semaine")
        else:
            actions.append(" Peut attendre")

    # Résumé court pour action_recommandee (1ère action)
    action_principale = actions[0]

    return {
        # Identité
        "deal_id": ctx.get("id"),
        "deal_name": ctx.get("deal_name", ""),
        "client_name": ctx.get("client_name", ""),
        "commercial": ctx.get("commercial", ""),
        # Équation
        "score_total": score_total,
        "p_importance": p_importance,
        "est_important": est_important,
        "classification": classification,
        "action_recommandee": action_principale,
        "actions": actions,  # Liste complète des tâches
        # Décomposition
        "score_detail": {
            "S_montant":      s_montant,       # 0-30 : montant deal
            "S_probabilite":  s_probabilite,   # 0-25 : avancement pipeline + interactions
            "S_urgence":      s_urgence,        # 0-20 : âge deal + lenteur progression
            "S_stagnation":   s_stagnation,     # 0-15 : densité interactions / âge
            "S_priorite":     s_priorite,       # 0-10 : revenu + complétude dossier
        },
        # Inputs bruts utilisés
        "inputs": {
            "expected_revenue": revenue,
            "stage_sequence": stage_seq,
            "stage_count_total": stage_total,
            "nb_messages": nb_msg,
            "nb_activities": nb_act,
            "nb_activities_done": nb_act_done,
            "deal_age_days": age_days,
            "has_email": has_email,
            "has_phone": has_phone,
            "has_description": has_desc,
        },
    }


