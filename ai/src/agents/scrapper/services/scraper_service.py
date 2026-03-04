# ai/src/agents/scrapper/services/scraper_service.py
from datetime import datetime, timezone
from typing import List, Dict

from playwright.sync_api import sync_playwright, Page, TimeoutError as PwTimeout
from scrapling.parser import Adaptor
from scrapling.fetchers import DynamicFetcher
from sqlalchemy.orm import Session

from ai.src.agents.scrapper.db.models import RawTender
from ai.src.agents.scrapper.utils.logger import log


# ─── Configuration ────────────────────────────────────────────────
TUNEPS_BASE_URL = "https://www.tuneps.tn"
TUNEPS_LISTING_URL = f"{TUNEPS_BASE_URL}/portail/offres"
PAGE_TIMEOUT = 60000  # 60 seconds

# CSS selectors — will be refined after first live test
SELECTORS = {
    "table": "table",
    "rows": "table tbody tr",
    "tender_number": "td:nth-child(1)",
    "buyer": "td:nth-child(2)",
    "pub_date": "td:nth-child(3)",
    "subject": "td:nth-child(4)",
    "deadline": "td:nth-child(5)",
    "master_id": "td:nth-child(6)",
    "info_button": "td:nth-child(7) a",
    "next_page": "button[aria-label='Next page'], a.next, li.next a",
}


# ─── Listing Scraper (scrapling — quick, no detail) ─────────────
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
        timeout=PAGE_TIMEOUT,
    )

    return _parse_listing_rows(response)


# ─── Full Scraper with Details (Playwright — clicks info buttons) ─
def scrape_with_details() -> List[Dict]:
    """
    Open a Playwright browser, scrape all listing pages,
    click each info icon to extract detail data, then go back.
    Returns list of tenders with both listing + detail data.
    """
    log.info(f"[SCRAPER_SERVICE] Starting full scrape with details...")
    all_tenders = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            viewport={"width": 1280, "height": 800},
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        )
        page = context.new_page()
        page.set_default_timeout(PAGE_TIMEOUT)

        # Navigate to listing
        log.info(f"[SCRAPER_SERVICE] Navigating to {TUNEPS_LISTING_URL}")
        page.goto(TUNEPS_LISTING_URL, wait_until="domcontentloaded")
        page.wait_for_selector(SELECTORS["table"], timeout=PAGE_TIMEOUT)

        page_num = 1
        while True:
            log.info(f"[SCRAPER_SERVICE] Processing page {page_num}...")

            # Parse listing rows from current page HTML
            html = page.content()
            adaptor = Adaptor(html, url=page.url)
            rows_data = _parse_listing_rows(adaptor)
            log.info(f"[SCRAPER_SERVICE] Page {page_num}: {len(rows_data)} tenders found")

            # For each row, click info button to get detail
            pw_rows = page.query_selector_all(SELECTORS["rows"])

            for i, tender in enumerate(rows_data):
                try:
                    # Click the info icon on row i
                    detail_data = _click_and_extract_detail(page, pw_rows, i)
                    tender["detail_data"] = detail_data
                    tender["detail_html"] = detail_data.pop("full_html", None)
                except Exception as e:
                    log.warning(f"[SCRAPER_SERVICE] Detail extraction failed for row {i} ({tender.get('tender_number')}): {e}")
                    tender["detail_data"] = {}
                    tender["detail_html"] = None

            all_tenders.extend(rows_data)

            # Try to go to next page
            if not _go_to_next_page(page):
                break
            page_num += 1

        browser.close()

    log.info(f"[SCRAPER_SERVICE] Total tenders with details: {len(all_tenders)}")
    return all_tenders


def _click_and_extract_detail(page: Page, pw_rows, row_index: int) -> Dict:
    """
    Click the info button on a specific row, wait for detail content,
    extract all visible fields, then navigate back to listing.
    """
    # Re-query rows (DOM may have changed)
    pw_rows = page.query_selector_all(SELECTORS["rows"])
    if row_index >= len(pw_rows):
        return {"error": "Row index out of bounds"}

    row = pw_rows[row_index]
    info_btn = row.query_selector(SELECTORS["info_button"])

    if not info_btn:
        return {"error": "No info button found in row"}

    # Remember current URL
    listing_url = page.url

    # Click the info button
    info_btn.click()

    # Wait for navigation or new content to load
    try:
        page.wait_for_load_state("domcontentloaded", timeout=15000)
        # Wait a bit more for Angular to render
        page.wait_for_timeout(2000)
    except PwTimeout:
        log.warning(f"[SCRAPER_SERVICE] Detail page load timeout for row {row_index}")

    # Check if URL changed (Angular route change)
    detail_url = page.url
    url_changed = detail_url != listing_url

    # Extract detail page content
    detail_html = page.content()
    adaptor = Adaptor(detail_html, url=detail_url)

    detail_data = {
        "full_html": detail_html,
        "full_text": adaptor.get_all_text() if hasattr(adaptor, 'get_all_text') else adaptor.text,
        "detail_url": detail_url if url_changed else None,
    }

    # Extract structured key-value fields
    fields = {}
    # Try common label-value patterns
    for label_sel, value_sel in [
        ("th", "td"),
        ("dt", "dd"),
        (".label", ".value"),
        ("label", "span"),
    ]:
        labels = adaptor.css(label_sel)
        values = adaptor.css(value_sel)
        for label, value in zip(labels, values):
            key = label.text.strip() if label.text else ""
            val = value.text.strip() if value.text else ""
            if key and val and key not in fields:
                fields[key] = val

    detail_data["fields"] = fields
    log.info(f"[SCRAPER_SERVICE] Detail: extracted {len(fields)} fields (URL changed: {url_changed})")

    # Navigate back to listing
    if url_changed:
        page.go_back(wait_until="domcontentloaded")
        try:
            page.wait_for_selector(SELECTORS["table"], timeout=15000)
            page.wait_for_timeout(1000)  # let Angular stabilize
        except PwTimeout:
            # Fallback: navigate directly to listing
            log.warning(f"[SCRAPER_SERVICE] go_back failed, navigating to listing directly")
            page.goto(TUNEPS_LISTING_URL, wait_until="domcontentloaded")
            page.wait_for_selector(SELECTORS["table"], timeout=PAGE_TIMEOUT)
    else:
        # If URL didn't change, detail might be a modal — press Escape or click back
        page.keyboard.press("Escape")
        page.wait_for_timeout(1000)

    return detail_data


def _go_to_next_page(page: Page) -> bool:
    """Try to click the next page button. Returns True if successful."""
    try:
        next_btn = page.query_selector(SELECTORS["next_page"])
        if next_btn and next_btn.is_enabled():
            next_btn.click()
            page.wait_for_load_state("domcontentloaded", timeout=15000)
            page.wait_for_timeout(1000)
            return True
    except Exception as e:
        log.info(f"[SCRAPER_SERVICE] No more pages or pagination error: {e}")
    return False


# ─── Listing Parser ──────────────────────────────────────────────
def _parse_listing_rows(adaptor) -> List[Dict]:
    """Parse listing rows from a scrapling Adaptor/response object."""
    rows = adaptor.css(SELECTORS["rows"])
    tenders = []

    for row in rows:
        master_id = _extract_text(row, SELECTORS["master_id"]).strip()

        tender = {
            "tender_number": _extract_text(row, SELECTORS["tender_number"]),
            "buyer": _extract_text(row, SELECTORS["buyer"]),
            "pub_date": _extract_text(row, SELECTORS["pub_date"]),
            "subject": _extract_text(row, SELECTORS["subject"]),
            "deadline": _extract_text(row, SELECTORS["deadline"]),
            "master_id": master_id,
            "row_html": row.html_content,
        }

        if tender["tender_number"]:
            tenders.append(tender)
        else:
            log.warning(f"[SCRAPER_SERVICE] Skipped row with empty tender number")

    return tenders


# ─── Full Pipeline: Scrape + Persist ─────────────────────────────
def scrape_and_persist(db: Session) -> Dict:
    """
    Full scrape pipeline:
    1. Scrape all listing pages + click detail for each
    2. Dedup against existing raw_tenders
    3. Persist to raw_tenders table
    Returns summary stats.
    """
    log.info(f"[SCRAPER_SERVICE] Starting full scrape pipeline...")

    # Step 1: Scrape with details
    tenders = scrape_with_details()

    if not tenders:
        log.warning(f"[SCRAPER_SERVICE] No tenders found")
        return {"total_scraped": 0, "new": 0, "skipped": 0}

    # Step 2: Dedup
    existing_numbers = set(
        row[0] for row in
        db.query(RawTender.tender_number).all()
    )
    log.info(f"[SCRAPER_SERVICE] Existing tenders in DB: {len(existing_numbers)}")

    new_tenders = [t for t in tenders if t["tender_number"] not in existing_numbers]
    skipped = len(tenders) - len(new_tenders)
    log.info(f"[SCRAPER_SERVICE] New tenders: {len(new_tenders)}, Skipped (already exist): {skipped}")

    # Step 3: Persist
    persisted = 0
    for tender in new_tenders:
        try:
            raw_tender = RawTender(
                tender_number=tender["tender_number"],
                raw_json={
                    "buyer": tender["buyer"],
                    "pub_date": tender["pub_date"],
                    "subject": tender["subject"],
                    "deadline": tender["deadline"],
                    "master_id": tender.get("master_id"),
                },
                detail_json=tender.get("detail_data") or None,
                raw_html=tender.get("row_html"),
                detail_html=tender.get("detail_html"),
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
