import os
from dotenv import load_dotenv

load_dotenv()

# ─── LLM ────────────────────────────────────────────────────────────────────
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
LLM_MODEL = os.getenv("CRM_LLM_MODEL", "gpt-4o")

# ─── PostgreSQL Odoo ─────────────────────────────────────────────────────────
ODOO_DB_HOST     = os.getenv("ODOO_DB_HOST", "localhost")
ODOO_DB_PORT     = int(os.getenv("ODOO_DB_PORT", "5432"))
ODOO_DB_NAME     = os.getenv("ODOO_DB_NAME", "admin")
ODOO_DB_USER     = os.getenv("ODOO_DB_USER", "postgres")
ODOO_DB_PASSWORD = os.getenv("ODOO_DB_PASSWORD", "postgres")

ODOO_DATABASE_URL = (
    f"postgresql://{ODOO_DB_USER}:{ODOO_DB_PASSWORD}"
    f"@{ODOO_DB_HOST}:{ODOO_DB_PORT}/{ODOO_DB_NAME}"
)

# ─── Twilio WhatsApp ─────────────────────────────────────────────────────────
TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID")
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN")
TWILIO_WHATSAPP_FROM = os.getenv("TWILIO_WHATSAPP_FROM", "whatsapp:+21650367824")
WHATSAPP_TEAM_NUMBERS = [
    n.strip() for n in os.getenv("WHATSAPP_TEAM_NUMBERS", "").split(",") if n.strip()
]

# ─── Scoring Thresholds ───────────────────────────────────────────────────────
DEAL_REVENUE_SEUIL = float(os.getenv("DEAL_REVENUE_SEUIL", "50000"))
DEAL_CRITICAL_THRESHOLD = int(os.getenv("DEAL_CRITICAL_THRESHOLD", "70"))
DEAL_IMPORTANT_THRESHOLD = int(os.getenv("DEAL_IMPORTANT_THRESHOLD", "50"))
DEAL_MODERATE_THRESHOLD = int(os.getenv("DEAL_MODERATE_THRESHOLD", "30"))

# ─── WhatsApp Report Schedule ─────────────────────────────────────────────────
# Format: "HH:MM" (24h) — heure d'envoi du rapport quotidien
WHATSAPP_REPORT_TIME = os.getenv("WHATSAPP_REPORT_TIME", "08:00")
