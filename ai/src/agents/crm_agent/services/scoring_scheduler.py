"""
CRM Agent — Scoring Scheduler (service autonome).

Démarre automatiquement avec FastAPI et :
  1. Au démarrage → score TOUS les deals existants dans Odoo
  2. Toutes les N minutes → détecte les deals nouveaux ou mis à jour
     (write_date > dernière synchronisation) et recalcule leur score

Utilise asyncio — aucune dépendance externe (pas d'APScheduler).
"""
import asyncio
import os
from datetime import datetime, timezone
from typing import Optional

from ..db.odoo_db import fetch_all_opportunities, fetch_deal_scoring_context
from ..scoring import score_deal_from_context
from ..utils.logger import log
from .whatsapp_service import send_deals_reminder
from ..config import WHATSAPP_TEAM_NUMBERS

# Intervalle entre deux synchronisations incrémentales (en secondes)
SYNC_INTERVAL = int(os.getenv("CRM_SYNC_INTERVAL_SECONDS", "900"))   # 15 min par défaut

# Numéro WhatsApp du destinataire (configurable via env)
WHATSAPP_TO = os.getenv("WHATSAPP_NOTIFY_NUMBER", "+21650367824")

# Timestamp ISO de la dernière synchronisation (None = jamais tournée)
_last_sync_time: Optional[datetime] = None
_scheduler_task: Optional[asyncio.Task] = None


# ─── Persistance ──────────────────────────────────────────────────────────────

def _save_score(scored: dict) -> None:
    """Sauvegarde un score dans crm_deal_scores (UPSERT par odoo_deal_id)."""
    from ai.src.data.db import SessionLocal
    from ai.src.agents.crm_agent.db.models import CrmDealScore
    import json as _json

    db = SessionLocal()
    try:
        detail = scored.get("score_detail", {})
        inputs = scored.get("inputs", {})
        odoo_id = int(scored.get("deal_id") or 0)

        # UPSERT : chercher un enregistrement existant pour ce deal
        existing = db.query(CrmDealScore).filter(
            CrmDealScore.odoo_deal_id == odoo_id
        ).first()

        actions_list = scored.get("actions", [])
        actions_str = _json.dumps(actions_list, ensure_ascii=False) if actions_list else None
        inputs_str = _json.dumps(inputs, ensure_ascii=False) if inputs else None

        if existing:
            # UPDATE
            existing.deal_name = scored.get("deal_name", "")
            existing.client_name = scored.get("client_name", "")
            existing.commercial = scored.get("commercial", "")
            existing.score_montant = detail.get("S_montant", 0)
            existing.score_probabilite = detail.get("S_probabilite", 0)
            existing.score_urgence = detail.get("S_urgence", 0)
            existing.score_stagnation = detail.get("S_stagnation", 0)
            existing.score_priorite = detail.get("S_priorite", 0)
            existing.score_total = scored.get("score_total", 0)
            existing.p_importance = scored.get("p_importance", 0)
            existing.est_important = scored.get("est_important", False)
            existing.classification = scored.get("classification", "")
            existing.action_recommandee = scored.get("action_recommandee", "")
            existing.actions_json = actions_str
            existing.inputs_json = inputs_str
            existing.expected_revenue = inputs.get("expected_revenue", 0)
            existing.stage_name = f"sequence={inputs.get('stage_sequence')}/{inputs.get('stage_count_total')}"
            existing.jours_inactif = inputs.get("deal_age_days")
            existing.evaluated_at = datetime.now(timezone.utc)
            existing.evaluated_by_session = "scheduler"
        else:
            # INSERT
            record = CrmDealScore(
                odoo_deal_id=odoo_id,
                deal_name=scored.get("deal_name", ""),
                client_name=scored.get("client_name", ""),
                commercial=scored.get("commercial", ""),
                score_montant=detail.get("S_montant", 0),
                score_probabilite=detail.get("S_probabilite", 0),
                score_urgence=detail.get("S_urgence", 0),
                score_stagnation=detail.get("S_stagnation", 0),
                score_priorite=detail.get("S_priorite", 0),
                score_total=scored.get("score_total", 0),
                p_importance=scored.get("p_importance", 0),
                est_important=scored.get("est_important", False),
                classification=scored.get("classification", ""),
                action_recommandee=scored.get("action_recommandee", ""),
                actions_json=actions_str,
                inputs_json=inputs_str,
                expected_revenue=inputs.get("expected_revenue", 0),
                probability_odoo=None,
                stage_name=f"sequence={inputs.get('stage_sequence')}/{inputs.get('stage_count_total')}",
                jours_restants=None,
                jours_inactif=inputs.get("deal_age_days"),
                evaluated_by_session="scheduler",
            )
            db.add(record)

        db.commit()
    except Exception as e:
        db.rollback()
        log.error("[SCHEDULER] save_score error deal_id=%s: %s", scored.get("deal_id"), e)
    finally:
        db.close()


# ─── Score d'un deal individuel ───────────────────────────────────────────────

def _score_and_save(deal_id: int) -> Optional[str]:
    """Score un deal et sauvegarde en base. Retourne la classification ou None si erreur."""
    try:
        ctx = fetch_deal_scoring_context(deal_id)
        if not ctx:
            return None
        ctx["id"] = deal_id
        scored = score_deal_from_context(ctx)
        _save_score(scored)
        return scored.get("classification")
    except Exception as e:
        log.error("[SCHEDULER] score_and_save error deal_id=%s: %s", deal_id, e)
        return None


# ─── Scoring initial (tous les deals) ─────────────────────────────────────────

async def _initial_scoring() -> None:
    """Score tous les deals Odoo au démarrage. Exécuté une seule fois."""
    global _last_sync_time

    log.info("[SCHEDULER]  Démarrage du scoring initial de tous les deals...")
    try:
        deals = await asyncio.get_event_loop().run_in_executor(
            None, lambda: fetch_all_opportunities(limit=1000)
        )
        if not deals:
            log.warning("[SCHEDULER] Aucun deal Odoo trouvé.")
            _last_sync_time = datetime.now(timezone.utc)
            return

        counts = {"CRITIQUE": 0, "IMPORTANT": 0, "MODERE": 0, "FAIBLE": 0, "error": 0}
        for deal in deals:
            deal_id = deal.get("id")
            cl = await asyncio.get_event_loop().run_in_executor(
                None, lambda did=deal_id: _score_and_save(did)
            )
            if cl:
                counts[cl.upper()] = counts.get(cl.upper(), 0) + 1
            else:
                counts["error"] += 1

        _last_sync_time = datetime.now(timezone.utc)
        log.info(
            "[SCHEDULER] ✅ Scoring initial terminé — %d deals: "
            "%d critique, %d important, %d modere, %d faible, %d erreurs",
            len(deals),
            counts["CRITIQUE"], counts["IMPORTANT"],
            counts["MODERE"], counts["FAIBLE"], counts["error"],
        )

        # Send WhatsApp reminder if urgent deals exist
        urgent_count = counts["CRITIQUE"] + counts["IMPORTANT"]
        if urgent_count > 0:
            await _send_whatsapp_for_urgent_deals()

    except Exception as e:
        log.error("[SCHEDULER] Erreur scoring initial: %s", e)
        _last_sync_time = datetime.now(timezone.utc)


# ─── Scoring incrémental (nouveaux deals / deals mis à jour) ──────────────────

async def _incremental_scoring() -> None:
    """Détecte et re-score les deals modifiés depuis la dernière synchronisation."""
    global _last_sync_time

    if _last_sync_time is None:
        return

    since = _last_sync_time.strftime("%Y-%m-%d %H:%M:%S")
    log.info("[SCHEDULER] Vérification des deals mis à jour depuis %s ...", since)

    try:
        from ..db.odoo_db import execute_safe_query
        rows = await asyncio.get_event_loop().run_in_executor(
            None,
            lambda: execute_safe_query(
                f"SELECT id FROM crm_lead "
                f"WHERE type = 'opportunity' AND write_date > '{since}' "
                f"ORDER BY write_date DESC LIMIT 200"
            )
        )

        if not rows:
            log.info("[SCHEDULER] Aucun deal mis à jour depuis la dernière synchro.")
            _last_sync_time = datetime.now(timezone.utc)
            return

        log.info("[SCHEDULER] %d deal(s) a re-scorer...", len(rows))
        for row in rows:
            deal_id = row["id"] if isinstance(row, dict) else row[0]
            await asyncio.get_event_loop().run_in_executor(
                None, lambda did=deal_id: _score_and_save(did)
            )

        _last_sync_time = datetime.now(timezone.utc)
        log.info("[SCHEDULER] ✅ Re-scoring incrémental terminé — %d deal(s) mis à jour.", len(rows))

        # Envoyer un rappel WhatsApp si des deals urgents existent après re-scoring
        await _send_whatsapp_for_urgent_deals()

    except Exception as e:
        log.error("[SCHEDULER] Erreur scoring incrémental: %s", e)
        _last_sync_time = datetime.now(timezone.utc)


# ─── Récupérer deals urgents depuis crm_deal_scores ──────────────────────────

def _fetch_urgent_deals_from_db() -> list:
    """Lit les deals CRITIQUE et IMPORTANT depuis crm_deal_scores (actions incluses)."""
    from ai.src.data.db import SessionLocal
    from ai.src.agents.crm_agent.db.models import CrmDealScore
    from sqlalchemy import or_
    import json as _json

    db = SessionLocal()
    try:
        records = (
            db.query(CrmDealScore)
            .filter(
                or_(
                    CrmDealScore.classification == "CRITIQUE",
                    CrmDealScore.classification == "IMPORTANT",
                )
            )
            .order_by(CrmDealScore.score_total.desc())
            .limit(10)
            .all()
        )

        deals = []
        for r in records:
            # Lire les actions depuis la colonne actions_json
            actions = []
            if r.actions_json:
                try:
                    actions = _json.loads(r.actions_json)
                except Exception:
                    pass

            deals.append({
                "deal_name": r.deal_name,
                "score_total": r.score_total,
                "classification": r.classification,
                "action_recommandee": r.action_recommandee,
                "actions": actions,
                "expected_revenue": r.expected_revenue,
            })

        return deals
    except Exception as e:
        log.error("[SCHEDULER] fetch_urgent_deals error: %s", e)
        return []
    finally:
        db.close()


async def _send_whatsapp_for_urgent_deals() -> None:
    """Envoie un rappel WhatsApp avec les deals urgents."""
    try:
        deals = await asyncio.get_event_loop().run_in_executor(
            None, _fetch_urgent_deals_from_db
        )
        if not deals:
            log.info("[SCHEDULER] Pas de deals urgents — pas de notification WhatsApp.")
            return

        # Envoyer au numéro principal
        result = await asyncio.get_event_loop().run_in_executor(
            None, lambda: send_deals_reminder(WHATSAPP_TO, deals)
        )
        log.info("[SCHEDULER] 📱 WhatsApp reminder envoyé à %s — status: %s", WHATSAPP_TO, result.get("status"))

        # Envoyer aussi aux numéros d'équipe si configurés
        for number in WHATSAPP_TEAM_NUMBERS:
            if number and number != WHATSAPP_TO:
                await asyncio.get_event_loop().run_in_executor(
                    None, lambda n=number: send_deals_reminder(n, deals)
                )

    except Exception as e:
        log.error("[SCHEDULER] WhatsApp notification error: %s", e)


# ─── Boucle principale du scheduler ──────────────────────────────────────────

async def _scoring_loop() -> None:
    """Boucle principale : scoring initial puis incrémental cyclique."""
    # 1. Scoring initial au démarrage
    await _initial_scoring()

    # 2. Boucle infinie : attend SYNC_INTERVAL secondes puis re-score
    while True:
        await asyncio.sleep(SYNC_INTERVAL)
        await _incremental_scoring()


# ─── API publique (start / stop) ──────────────────────────────────────────────

def start_scoring_scheduler() -> None:
    """Démarre le scheduler en arrière-plan (à appeler depuis le lifespan FastAPI)."""
    global _scheduler_task
    loop = asyncio.get_event_loop()
    _scheduler_task = loop.create_task(_scoring_loop())
    log.info(
        "[SCHEDULER]  Scoring scheduler démarré (intervalle: %ds = %dmin)",
        SYNC_INTERVAL, SYNC_INTERVAL // 60,
    )


def stop_scoring_scheduler() -> None:
    """Arrête le scheduler proprement (à appeler au shutdown FastAPI)."""
    global _scheduler_task
    if _scheduler_task and not _scheduler_task.done():
        _scheduler_task.cancel()
        log.info("[SCHEDULER] 🛑 Scoring scheduler arrêté.")
