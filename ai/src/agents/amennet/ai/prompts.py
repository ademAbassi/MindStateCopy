"""System prompts loader + per-language adaptation."""
from pathlib import Path
from ..core.i18n import style_guide_for_lang, LANGUAGE_NAMES


_PROMPT_PATH = Path(__file__).parent.parent / "prompts" / "system_prompt.md"


def _load_base() -> str:
    if _PROMPT_PATH.exists():
        return _PROMPT_PATH.read_text(encoding="utf-8")
    return _FALLBACK_PROMPT


def build_system_prompt(user: dict, lang: str, proactive_events: list[dict] | None = None) -> str:
    base = _load_base()
    full_name = user.get("full_name", "Client")
    user_id = user.get("user_id", "unknown")
    language_pref = user.get("language_pref", "fr")

    context_block = f"""

---

## CONTEXTE SESSION

- Client : **{full_name}** (ID : `{user_id}`)
- Langue détectée : **{LANGUAGE_NAMES.get(lang, lang)}** — {style_guide_for_lang(lang)}
- Préférence langue client : `{language_pref}`
- Canal : Web banking (amennet.com.tn)
- Heure actuelle : server-now
"""

    if proactive_events:
        context_block += "\n### Événements proactifs à considérer\n"
        for ev in proactive_events:
            context_block += f"- **{ev.get('type')}** : {ev.get('summary')}\n"

    return base + context_block


_FALLBACK_PROMPT = """Tu es l'assistant bancaire IA Amen Bank (MindState).
Réponds de manière concise, professionnelle et chaleureuse.
Utilise toujours les outils pour obtenir des données réelles, n'invente rien.
Pour toute action sensible (virement, blocage), confirme avec l'utilisateur avant d'exécuter."""
