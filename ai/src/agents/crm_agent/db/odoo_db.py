# ai/src/agents/crm_agent/db/odoo_db.py
"""
Couche d'accès aux données PostgreSQL Odoo CRM.
Lecture seule (SELECT) sauf pour la création de deals (INSERT sur crm_lead).
"""
import psycopg2
import psycopg2.extras
from contextlib import contextmanager
from typing import List, Dict, Any, Optional
from ..config import ODOO_DATABASE_URL


@contextmanager
def get_db_connection():
    """Context manager pour la connexion PostgreSQL Odoo."""
    conn = psycopg2.connect(ODOO_DATABASE_URL)
    try:
        yield conn
    finally:
        conn.close()


def fetch_all_opportunities(limit: int = 500) -> List[Dict]:
    """
    Récupère toutes les opportunités actives avec leurs informations clés.
    Utilisé pour le scoring et le rapport quotidien.
    """
    query = """
        SELECT
        cl.id,
        cl.name AS deal_name,
        COALESCE(rp.name, cl.partner_name) AS client_name,
        COALESCE(rp.email, cl.email_from) AS client_email,
        COALESCE(rp.phone, cl.phone) AS client_phone,

        ru_p.name AS commercial,

        cl.expected_revenue,
        cl.probability,
        cl.priority,
        cl.date_deadline,
        cl.write_date,
        cl.create_date,
        cs.name AS stage_name,

        COALESCE(cl.description, '') AS description,
        cl.email_from,
        cl.phone AS deal_phone,

        CASE
            WHEN cl.date_deadline IS NOT NULL
            THEN (cl.date_deadline - CURRENT_DATE)
            ELSE NULL
        END AS jours_restants,

        (NOW()::date - cl.write_date::date) AS jours_inactif

    FROM crm_lead cl
    LEFT JOIN res_partner rp ON cl.partner_id = rp.id
    LEFT JOIN res_users ru ON cl.user_id = ru.id
    LEFT JOIN res_partner ru_p ON ru.partner_id = ru_p.id
    LEFT JOIN crm_stage cs ON cl.stage_id = cs.id

    WHERE cl.type = 'opportunity'
    AND cl.active = TRUE
    AND (cl.partner_id IS NOT NULL OR cl.email_from IS NOT NULL OR cl.expected_revenue > 0)

    ORDER BY cl.expected_revenue DESC NULLS LAST, cl.write_date DESC
    LIMIT  %s
    """
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(query, (limit,))
            return [dict(row) for row in cur.fetchall()]


def fetch_deal_by_id(deal_id: int) -> Optional[Dict]:
    """Récupère un deal spécifique par son ID avec tous les détails."""
    query = """
        SELECT
            cl.*,
            rp.name         AS client_name,
            rp.email        AS client_email,
            rp.phone        AS client_phone,
            rp.street       AS client_street,
            rp.city         AS client_city,
            cs.name         AS stage_name,
            ru_p.name       AS commercial,
            ru_p.email      AS commercial_email
        FROM crm_lead cl
        LEFT JOIN res_partner rp ON cl.partner_id = rp.id
        LEFT JOIN res_users ru ON cl.user_id = ru.id
        LEFT JOIN res_partner ru_p ON ru.partner_id = ru_p.id
        LEFT JOIN crm_stage cs ON cl.stage_id = cs.id
        WHERE cl.id = %s AND cl.type = 'opportunity'
    """
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(query, (deal_id,))
            row = cur.fetchone()
            return dict(row) if row else None


def fetch_deal_scoring_context(deal_id: int) -> Dict:
    """
    Récupère les données brutes nécessaires aux fonctions de scoring indépendantes.
    N'utilise PAS les champs Odoo : probability, date_deadline, write_date, priority.

    Retourne :
        - stage_sequence    : Position de l'étape dans le pipeline (ordre = avancement)
        - stage_count_total : Nombre total d'étapes dans le pipeline
        - nb_messages       : Nombre de messages/emails échangés sur ce deal
        - nb_activities     : Nombre d'activités planifiées ou réalisées
        - nb_activities_done: Nombre d'activités marquées comme faites
        - deal_age_days     : Âge du deal en jours (depuis create_date)
        - has_email         : Le client a-t-il un email renseigné ?
        - has_phone         : Le client a-t-il un téléphone renseigné ?
        - has_description   : Le deal a-t-il une description/notes ?
        - expected_revenue  : Montant attendu du deal
        - create_date       : Date de création du deal
    """
    query = """
        SELECT
            cl.id,
            cl.name                             AS deal_name,
            cl.expected_revenue,
            cl.create_date,

            -- Position de l'étape dans le pipeline (séquence)
            COALESCE(cs.sequence, 0)            AS stage_sequence,

            -- Nombre total d'étapes actives dans le pipeline
            (SELECT COUNT(*) FROM crm_stage) AS stage_count_total,

            -- Nombre de messages/emails sur ce deal
            (
                SELECT COUNT(*) FROM mail_message
                WHERE model = 'crm.lead'
                  AND res_id = cl.id
                  AND message_type IN ('email', 'comment')
            )                                   AS nb_messages,

            -- Nombre d'activités planifiées
            (
                SELECT COUNT(*) FROM mail_activity
                WHERE res_model = 'crm.lead'
                  AND res_id = cl.id
            )                                   AS nb_activities,

            -- Nombre d'activités marquées comme faites (dans mail_message de type activity)
            (
                SELECT COUNT(*) FROM mail_message
                WHERE model = 'crm.lead'
                  AND res_id = cl.id
                  AND message_type = 'email'
                  AND subtype_id IS NOT NULL
            )                                   AS nb_activities_done,

            -- Âge du deal en jours (indépendant de write_date)
            (NOW()::date - cl.create_date::date) AS deal_age_days,

            -- Complétude du dossier
            (cl.email_from IS NOT NULL AND cl.email_from != '') AS has_email,
            (cl.phone IS NOT NULL AND cl.phone != '')           AS has_phone,
            (cl.description IS NOT NULL AND cl.description != '') AS has_description,

            COALESCE(rp.name, cl.partner_name)  AS client_name,
            ru_p.name                           AS commercial

        FROM crm_lead cl
        LEFT JOIN res_partner rp ON cl.partner_id = rp.id
        LEFT JOIN res_users ru ON cl.user_id = ru.id
        LEFT JOIN res_partner ru_p ON ru.partner_id = ru_p.id
        LEFT JOIN crm_stage cs ON cl.stage_id = cs.id
        WHERE cl.id = %s AND cl.type = 'opportunity'
    """
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(query, (deal_id,))
            row = cur.fetchone()
            return dict(row) if row else {}


def fetch_all_scoring_contexts(limit: int = 500) -> List[Dict]:
    """
    Batch version of fetch_deal_scoring_context() — fetches scoring data
    for ALL active deals in a SINGLE SQL query.
    Uses LEFT JOIN with aggregated subqueries instead of correlated sub-selects.
    """
    query = """
        SELECT
            cl.id,
            cl.name                             AS deal_name,
            cl.expected_revenue,
            cl.create_date,

            COALESCE(cs.sequence, 0)            AS stage_sequence,
            (SELECT COUNT(*) FROM crm_stage)    AS stage_count_total,

            COALESCE(msg_counts.nb_messages, 0)     AS nb_messages,
            COALESCE(act_counts.nb_activities, 0)   AS nb_activities,
            COALESCE(msg_done.nb_activities_done, 0) AS nb_activities_done,

            (NOW()::date - cl.create_date::date) AS deal_age_days,

            (cl.email_from IS NOT NULL AND cl.email_from != '') AS has_email,
            (cl.phone IS NOT NULL AND cl.phone != '')           AS has_phone,
            (cl.description IS NOT NULL AND cl.description != '') AS has_description,

            COALESCE(rp.name, cl.partner_name)  AS client_name,
            ru_p.name                           AS commercial

        FROM crm_lead cl
        LEFT JOIN res_partner rp ON cl.partner_id = rp.id
        LEFT JOIN res_users ru ON cl.user_id = ru.id
        LEFT JOIN res_partner ru_p ON ru.partner_id = ru_p.id
        LEFT JOIN crm_stage cs ON cl.stage_id = cs.id

        -- Aggregated message counts
        LEFT JOIN (
            SELECT res_id, COUNT(*) AS nb_messages
            FROM mail_message
            WHERE model = 'crm.lead'
              AND message_type IN ('email', 'comment')
            GROUP BY res_id
        ) msg_counts ON msg_counts.res_id = cl.id

        -- Aggregated activity counts
        LEFT JOIN (
            SELECT res_id, COUNT(*) AS nb_activities
            FROM mail_activity
            WHERE res_model = 'crm.lead'
            GROUP BY res_id
        ) act_counts ON act_counts.res_id = cl.id

        -- Aggregated done activity counts
        LEFT JOIN (
            SELECT res_id, COUNT(*) AS nb_activities_done
            FROM mail_message
            WHERE model = 'crm.lead'
              AND message_type = 'email'
              AND subtype_id IS NOT NULL
            GROUP BY res_id
        ) msg_done ON msg_done.res_id = cl.id

        WHERE cl.type = 'opportunity'
          AND cl.active = TRUE

        ORDER BY cl.expected_revenue DESC NULLS LAST
        LIMIT %s
    """
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(query, (limit,))
            return [dict(row) for row in cur.fetchall()]




def fetch_deal_messages(deal_id: int, limit: int = 20) -> List[Dict]:
    """
    Récupère l'historique complet des messages/emails d'un deal.
    Utilisé pour la génération d'emails personnalisés (RAG sur historique).
    """
    query = """
        SELECT
            m.date,
            m.body,
            m.subject,
            m.message_type,
            rp.name AS author_name
        FROM mail_message m
        LEFT JOIN res_partner rp ON m.author_id = rp.id
        WHERE m.model = 'crm.lead'
          AND m.res_id = %s
          AND m.message_type IN ('email', 'comment')
        ORDER BY m.date DESC
        LIMIT %s
    """
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(query, (deal_id, limit))
            return [dict(row) for row in cur.fetchall()]


def fetch_pipeline_summary() -> Dict:
    """Résumé global du pipeline CRM."""
    query = """
    SELECT
        COUNT(*) AS nb_deals,
        COALESCE(SUM(expected_revenue), 0) AS pipeline_total,
        COALESCE(SUM(expected_revenue * probability / 100), 0) AS pipeline_pondere,
        COALESCE(AVG(probability), 0) AS probabilite_moyenne,
        COUNT(*) FILTER ( WHERE date_deadline IS NOT NULL AND date_deadline < CURRENT_DATE) AS deals_en_retard,
        COUNT(*) FILTER ( WHERE (NOW()::date - write_date::date) > 14) AS deals_stagnants
    FROM crm_lead
    WHERE type = 'opportunity' AND active = TRUE;
    """
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(query)
            row = cur.fetchone()
            return dict(row) if row else {}


def execute_safe_query(sql: str) -> List[Dict]:
    """
    Exécute une requête SQL générée par le LLM.
    SÉCURITÉ : Seules les requêtes SELECT sont autorisées.
    """
    sql_stripped = sql.strip()
    if not sql_stripped.upper().startswith("SELECT"):
        raise ValueError(
            "Seules les requêtes SELECT sont autorisées pour des raisons de sécurité."
        )
    # Bloquer les sous-requêtes destructrices
    forbidden_keywords = ["DROP", "DELETE", "INSERT", "UPDATE", "TRUNCATE", "ALTER"]
    sql_upper = sql_stripped.upper()
    for kw in forbidden_keywords:
        if kw in sql_upper:
            raise ValueError(f"Mot-clé interdit détecté : {kw}")

    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(sql_stripped)
            return [dict(row) for row in cur.fetchall()]


def fetch_crm_stages() -> List[Dict]:
    """Récupère toutes les étapes du pipeline CRM (id, name, sequence)."""
    query = """
        SELECT id, name, sequence
        FROM crm_stage
        ORDER BY sequence ASC
    """
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(query)
            return [dict(row) for row in cur.fetchall()]


def create_deal_in_odoo(
    name: str,
    deal_type: str = "opportunity",
    partner_name: Optional[str] = None,
    email_from: Optional[str] = None,
    phone: Optional[str] = None,
    expected_revenue: float = 0.0,
    description: Optional[str] = None,
    stage_id: Optional[int] = None,
    user_id: Optional[int] = None,
) -> Dict:
    """
    Crée un nouveau deal (opportunité ou lead) dans la table crm_lead d'Odoo.

    Args:
        name:             Nom du deal (obligatoire)
        deal_type:        'opportunity' ou 'lead' (défaut: opportunity)
        partner_name:     Nom du client
        email_from:       Email du client
        phone:            Téléphone du client
        expected_revenue: Montant attendu (TND)
        description:      Notes / description du deal
        stage_id:         ID de l'étape du pipeline (défaut: première étape)
        user_id:          ID du commercial Odoo (res.users)

    Returns:
        Dict avec le nouvel ID du deal créé et ses infos.
    """
    # Si pas de stage_id, prendre la première étape du pipeline
    if stage_id is None:
        stages = fetch_crm_stages()
        if stages:
            stage_id = stages[0]["id"]

    # Si pas de user_id, assigner au compte Odoo par défaut
    if user_id is None:
        with get_db_connection() as conn:
            with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
                cur.execute(
                    "SELECT id FROM res_users WHERE login = %s AND active = TRUE LIMIT 1",
                    ("badreddinenourhene@gmail.com",),
                )
                row = cur.fetchone()
                if row:
                    user_id = row["id"]

    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(
                """
                INSERT INTO crm_lead (
                    name, type, partner_name, email_from, phone,
                    expected_revenue, description, stage_id, user_id,
                    active, probability, priority,
                    create_date, write_date
                ) VALUES (
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    TRUE, 10, '0',
                    NOW(), NOW()
                )
                RETURNING id, name, type, partner_name, email_from,
                          phone, expected_revenue, stage_id, create_date
                """,
                (
                    name, deal_type, partner_name, email_from, phone,
                    expected_revenue, description, stage_id, user_id,
                ),
            )
            conn.commit()
            row = cur.fetchone()
            return dict(row) if row else {}


def update_deal_in_odoo(deal_id: int, **fields) -> Dict:
    """
    Met à jour un deal existant dans crm_lead.

    Args:
        deal_id: ID du deal à modifier
        **fields: Champs à mettre à jour (name, partner_name, email_from,
                  phone, expected_revenue, description, stage_id, user_id,
                  probability, priority, date_deadline)

    Returns:
        Dict avec les infos du deal mis à jour.
    """
    # Champs autorisés à la mise à jour
    allowed_fields = {
        "name", "partner_name", "email_from", "phone",
        "expected_revenue", "description", "stage_id", "user_id",
        "probability", "priority", "date_deadline", "type",
    }

    # Filtrer les champs valides et non-None
    updates = {k: v for k, v in fields.items() if k in allowed_fields and v is not None}
    if not updates:
        return {"error": "Aucun champ valide a mettre a jour."}

    # Toujours mettre à jour write_date
    set_clauses = [f"{col} = %s" for col in updates.keys()]
    set_clauses.append("write_date = NOW()")
    values = list(updates.values())
    values.append(deal_id)

    query = f"""
        UPDATE crm_lead
        SET {', '.join(set_clauses)}
        WHERE id = %s AND type IN ('opportunity', 'lead')
        RETURNING id, name, type, partner_name, email_from, phone,
                  expected_revenue, stage_id, user_id, write_date
    """

    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(query, values)
            conn.commit()
            row = cur.fetchone()
            return dict(row) if row else {}


def delete_deal_in_odoo(deal_id: int, hard_delete: bool = False) -> Dict:
    """
    Supprime un deal dans crm_lead.

    Par défaut, fait un soft delete (active = FALSE) pour garder l'historique.
    Si hard_delete=True, supprime définitivement le record.

    Args:
        deal_id:     ID du deal à supprimer
        hard_delete: True = suppression définitive, False = désactivation (défaut)

    Returns:
        Dict avec le statut de la suppression.
    """
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            if hard_delete:
                cur.execute(
                    "DELETE FROM crm_lead WHERE id = %s RETURNING id, name",
                    (deal_id,),
                )
            else:
                cur.execute(
                    """
                    UPDATE crm_lead
                    SET active = FALSE, write_date = NOW()
                    WHERE id = %s
                    RETURNING id, name
                    """,
                    (deal_id,),
                )
            conn.commit()
            row = cur.fetchone()
            if row:
                mode = "supprime definitivement" if hard_delete else "desactive"
                return {
                    "status": "ok",
                    "deal_id": row["id"],
                    "deal_name": row["name"],
                    "mode": mode,
                }
            else:
                return {"error": f"Deal ID {deal_id} non trouve dans Odoo."}


def log_email_in_odoo(
    deal_id: int,
    subject: str,
    body_html: str,
    email_to: str,
    author_name: str = "CRM Agent",
) -> Dict:
    """
    Enregistre un email envoyé dans l'historique Odoo (mail_message)
    lié au deal (crm.lead).

    Args:
        deal_id:     ID du deal (crm_lead.id)
        subject:     Objet de l'email
        body_html:   Corps HTML de l'email
        email_to:    Destinataire
        author_name: Nom de l'expéditeur (défaut: CRM Agent)

    Returns:
        Dict avec l'ID du message créé.
    """
    with get_db_connection() as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(
                """
                INSERT INTO mail_message (
                    model, res_id, message_type, subtype_id,
                    subject, body, email_from,
                    record_name, date
                ) VALUES (
                    'crm.lead', %s, 'email',
                    (SELECT id FROM mail_message_subtype WHERE name = 'Discussions' LIMIT 1),
                    %s, %s, %s,
                    (SELECT name FROM crm_lead WHERE id = %s),
                    NOW()
                )
                RETURNING id, date
                """,
                (deal_id, subject, body_html, f"{author_name} <{email_to}>", deal_id),
            )
            conn.commit()
            row = cur.fetchone()
            return {"status": "ok", "message_id": row["id"], "date": str(row["date"])} if row else {}
