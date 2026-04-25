"""Language detection & multilingual support (FR / AR / Tunisian dialect).

The key differentiator vs existing AmenBot: native Tunisian dialect detection.
We use a lightweight heuristic (dialect markers) plus langdetect as fallback.
"""
from __future__ import annotations
import re


# Tunisian dialect markers. Written in Arabic script OR Latin ("Arabizi"/chat).
TUNISIAN_MARKERS_LATIN = {
    "chnowa", "chnia", "kifech", "lehne", "barcha", "yezi", "mafammech",
    "fisa3", "3andi", "3andek", "rani", "ena", "enti", "aslema", "slemtek",
    "normelemnt", "bech", "tawa", "taw", "machi", "mouch", "eya", "eeya",
    "winek", "win", "chkoun", "moch", "manich", "mahich", "7al", "3ala",
    "nhabb", "nhib", "n7eb", "bhit", "sbir", "yaaw", "khouya", "bahi",
    "okey", "bon", "ok", "normal", "el", "fi", "chwaya", "kol", "kbir",
}

TUNISIAN_MARKERS_ARABIC = {
    "شنوة", "كيفاش", "برشا", "يزي", "معنديش", "فيسع", "راني", "آنا",
    "أسلامة", "توا", "باش", "وين", "شكون", "موش", "نحب", "نحبّ",
    "خويا", "باهي", "بركة", "عاسلامة", "عسلامة", "فما", "فمة",
}

ARABIC_REGEX = re.compile(r"[\u0600-\u06FF]")


def detect_language(text: str) -> str:
    """Returns 'tn' (Tunisian), 'ar' (Modern Standard Arabic), 'fr' (French), or 'en'."""
    if not text:
        return "fr"

    t = text.lower().strip()
    words = set(re.findall(r"\w+", t))

    latin_matches = len(words & TUNISIAN_MARKERS_LATIN)
    arabic_matches = sum(1 for m in TUNISIAN_MARKERS_ARABIC if m in text)

    has_arabic_script = bool(ARABIC_REGEX.search(text))

    if latin_matches >= 2 or (latin_matches >= 1 and len(words) <= 4):
        return "tn"
    if arabic_matches >= 1:
        return "tn"
    if has_arabic_script:
        return "ar"

    try:
        from langdetect import detect
        lang = detect(text)
        return lang if lang in {"fr", "en"} else "fr"
    except Exception:
        return "fr"


LANGUAGE_NAMES = {
    "fr": "Français",
    "ar": "العربية الفصحى",
    "tn": "الدارجة التونسية (Tunisian)",
    "en": "English",
}


def style_guide_for_lang(lang: str) -> str:
    """Returns a short style directive injected in the system prompt."""
    return {
        "fr": "Réponds en français professionnel et chaleureux, tournures bancaires claires.",
        "ar": "أجب بالعربية الفصحى البسيطة، بلغة مصرفية واضحة واحترافية.",
        "tn": (
            "Réponds en dialecte tunisien naturel (Arabizi ou arabe), "
            "décontracté mais respectueux. Utilise des mots comme : bonjour=aslema, "
            "merci=yaichek, oui=ey, virement=virement/7wela, solde=solde/el mablagh. "
            "Reste concis, comme un conseiller qui parle à un ami."
        ),
        "en": "Answer in clear, professional English with banking terminology.",
    }.get(lang, "Réponds en français.")
