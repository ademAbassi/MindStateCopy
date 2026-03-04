# ai/src/agents/scrapper/services/scraper_service.py
from datetime import datetime, timezone
from typing import List, Dict, Optional

from scrapling.fetchers import DynamicFetcher
from sqlalchemy.orm import Session

from ai.src.agents.scrapper.db.models import RawTender
from ai.src.agents.scrapper.utils.logger import log


# ─── Configuration ────────────────────────────────────────────────
TUNEPS_BASE_URL = "https://www.tuneps.tn"
TUNEPS_LISTING_URL = f"{TUNEPS_BASE_URL}/portail/offres"

# CSS selectors — will be refined after first live test
SELECTORS = {
    "table": "table",
    "rows": "table tbody tr",
    "tender_number": "td:nth-child(1)",
    "buyer": "td:nth-child(2)",
    "pub_date": "td:nth-child(3)",
    "subject": "td:nth-child(4)",
    "deadline": "td:nth-child(5)",
    "detail_link": "td:last-child a",
    "next_page": "a.next, li.next a, button.next",
}


# ─── Listing Scraper ─────────────────────────────────────────────
def scrape_listing(page_url: str = TUNEPS_LISTING_URL) -> List[Dict]:
    """
    Fetch the TUNEPS listing page and extract all tender rows.
    Returns a list of dicts with raw listing data.
    """
    log.info(f"[SCRAPER_SERVICE] Scraping listing page: {page_url}")

    response = DynamicFetcher.fetch(
        page_url,
        headless=True,
        network_idle=True,
        wait_selector=SELECTORS["table"],
        timeout=30000,
    )

    rows = response.css(SELECTORS["rows"])
    log.info(f"[SCRAPER_SERVICE] Found {len(rows)} rows on listing page")

    tenders = []
    for row in rows:
        tender = {
            "tender_number": _extract_text(row, SELECTORS["tender_number"]),
            "buyer": _extract_text(row, SELECTORS["buyer"]),
            "pub_date": _extract_text(row, SELECTORS["pub_date"]),
            "subject": _extract_text(row, SELECTORS["subject"]),
            "deadline": _extract_text(row, SELECTORS["deadline"]),
            "detail_url": _extract_href(row, SELECTORS["detail_link"]),
            "row_html": row.html_content,
        }

        if tender["tender_number"]:
            tenders.append(tender)
        else:
            log.warning(f"[SCRAPER_SERVICE] Skipped row with empty tender number")

    return tenders


def scrape_all_pages() -> List[Dict]:
    """
    Scrape all listing pages by following pagination.
    Returns a combined list of all tender dicts.
    """
    all_tenders = []
    page_url = TUNEPS_LISTING_URL
    page_num = 1

    while page_url:
        log.info(f"[SCRAPER_SERVICE] Scraping page {page_num}...")
        response = DynamicFetcher.fetch(
            page_url,
            headless=True,
            network_idle=True,
            wait_selector=SELECTORS["table"],
            timeout=30000,
        )

        rows = response.css(SELECTORS["rows"])
        log.info(f"[SCRAPER_SERVICE] Page {page_num}: found {len(rows)} rows")

        for row in rows:
            tender = {
                "tender_number": _extract_text(row, SELECTORS["tender_number"]),
                "buyer": _extract_text(row, SELECTORS["buyer"]),
                "pub_date": _extract_text(row, SELECTORS["pub_date"]),
                "subject": _extract_text(row, SELECTORS["subject"]),
                "deadline": _extract_text(row, SELECTORS["deadline"]),
                "detail_url": _extract_href(row, SELECTORS["detail_link"]),
                "row_html": row.html_content,
            }
            if tender["tender_number"]:
                all_tenders.append(tender)

        # Check for next page
        next_link = response.css(SELECTORS["next_page"])
        if next_link:
            next_href = next_link.attrib.get("href", "")
            if next_href and next_href.startswith("http"):
                page_url = next_href
            elif next_href:
                page_url = f"{TUNEPS_BASE_URL}{next_href}"
            else:
                page_url = None
        else:
            page_url = None

        page_num += 1

    log.info(f"[SCRAPER_SERVICE] Total tenders scraped across all pages: {len(all_tenders)}")
    return all_tenders


# ─── Detail Page Scraper ─────────────────────────────────────────
def scrape_detail(detail_url: str) -> Dict:
    """
    Fetch a single tender's detail page and extract all available fields.
    Returns a dict of detail data.
    """
    log.info(f"[SCRAPER_SERVICE] Scraping detail page: {detail_url}")

    try:
        response = DynamicFetcher.fetch(
            detail_url,
            headless=True,
            network_idle=True,
            timeout=30000,
        )

        # Extract all visible text content as key-value pairs
        detail_data = {
            "full_html": response.html_content,
            "full_text": response.text,
        }

        # Try to extract structured fields (labels + values)
        # These selectors will be refined after first live test
        labels = response.css("th, dt, label, .label, .field-label")
        values = response.css("td, dd, .value, .field-value")

        fields = {}
        for label, value in zip(labels, values):
            key = label.text.strip() if label.text else ""
            val = value.text.strip() if value.text else ""
            if key:
                fields[key] = val

        detail_data["fields"] = fields
        log.info(f"[SCRAPER_SERVICE] Extracted {len(fields)} fields from detail page")

        return detail_data

    except Exception as e:
        log.error(f"[SCRAPER_SERVICE] Failed to scrape detail page {detail_url}: {e}")
        return {"error": str(e)}


# ─── Full Pipeline: Scrape + Persist ─────────────────────────────
def scrape_and_persist(db: Session) -> Dict:
    """
    Full scrape pipeline:
    1. Scrape all listing pages
    2. Dedup against existing raw_tenders
    3. Scrape detail pages for new tenders
    4. Persist to raw_tenders table
    Returns summary stats.
    """
    log.info(f"[SCRAPER_SERVICE] Starting full scrape pipeline...")

    # Step 1: Scrape all listing pages
    tenders = scrape_all_pages()

    if not tenders:
        log.warning(f"[SCRAPER_SERVICE] No tenders found on listing pages")
        return {"total_scraped": 0, "new": 0, "skipped": 0}

    # Step 2: Dedup — get existing tender numbers
    existing_numbers = set(
        row[0] for row in
        db.query(RawTender.tender_number).all()
    )
    log.info(f"[SCRAPER_SERVICE] Existing tenders in DB: {len(existing_numbers)}")

    new_tenders = [t for t in tenders if t["tender_number"] not in existing_numbers]
    skipped = len(tenders) - len(new_tenders)
    log.info(f"[SCRAPER_SERVICE] New tenders: {len(new_tenders)}, Skipped (already exist): {skipped}")

    # Step 3 & 4: Scrape detail pages and persist
    persisted = 0
    for tender in new_tenders:
        try:
            # Scrape detail page if URL is available
            detail_data = {}
            detail_html = None
            if tender.get("detail_url"):
                detail_data = scrape_detail(tender["detail_url"])
                detail_html = detail_data.pop("full_html", None)

            # Persist to DB
            raw_tender = RawTender(
                tender_number=tender["tender_number"],
                raw_json={
                    "buyer": tender["buyer"],
                    "pub_date": tender["pub_date"],
                    "subject": tender["subject"],
                    "deadline": tender["deadline"],
                },
                detail_json=detail_data if detail_data else None,
                raw_html=tender.get("row_html"),
                detail_html=detail_html,
                source_url=TUNEPS_LISTING_URL,
                scraped_at=datetime.now(timezone.utc),
                is_normalized=False,
            )
            db.add(raw_tender)
            persisted += 1

        except Exception as e:
            log.error(f"[SCRAPER_SERVICE] Failed to process tender {tender['tender_number']}: {e}")
            continue

    db.commit()
    log.info(f"[SCRAPER_SERVICE] Persisted {persisted} new tenders to raw_tenders")

    return {
        "total_scraped": len(tenders),
        "new": persisted,
        "skipped": skipped,
    }


# ─── Helpers ─────────────────────────────────────────────────────
def _extract_text(element, selector: str) -> str:
    """Safely extract text content from a CSS-selected child element."""
    found = element.css(selector)
    if found:
        return found[0].text.strip() if found[0].text else ""
    return ""


def _extract_href(element, selector: str) -> Optional[str]:
    """Safely extract href attribute from a CSS-selected child element."""
    found = element.css(selector)
    if found:
        href = found[0].attrib.get("href", "")
        if href and not href.startswith("http"):
            return f"{TUNEPS_BASE_URL}{href}"
        return href if href else None
    return None
