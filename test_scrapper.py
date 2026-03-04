# ai/src/agents/scrapper/test_scrapper.py
"""
Standalone test runner for scrapper backend functions.

Usage:
    python test_scrapper.py --test all
    python test_scrapper.py --test parse_json
    python test_scrapper.py --test scrape_listing
    python test_scrapper.py --test scrape_detail
    python test_scrapper.py --test scrape_and_persist
    python test_scrapper.py --test call_llm
    python test_scrapper.py --test normalize_single
    python test_scrapper.py --test normalize_all
    python test_scrapper.py --test date_parsing
"""
import argparse
import json
import sys
import traceback

from ai.src.agents.scrapper.utils.logger import log


# ─── Helpers ─────────────────────────────────────────────────────

def _pass(name: str, detail: str = ""):
    log.info(f"[TEST] ✅ {name} PASSED{f' — {detail}' if detail else ''}")


def _fail(name: str, err):
    log.error(f"[TEST] ❌ {name} FAILED — {err}")
    traceback.print_exc()


def _get_db():
    """Create a fresh DB session for testing."""
    from ai.src.data.db import SessionLocal
    return SessionLocal()


# ─── Test 1: parse_json_response ─────────────────────────────────

def test_parse_json():
    """Test JSON parsing from LLM response strings (pure logic, no deps)."""
    from ai.src.agents.scrapper.services.llm_service import parse_json_response

    name = "parse_json_response"
    cases = [
        # (input, should_succeed)
        ('{"key": "value"}', True),
        ('```json\n{"key": "value"}\n```', True),
        ('```\n{"key": "value"}\n```', True),
        ('  \n```json\n{"a": 1, "b": [1,2]}\n```\n  ', True),
        ('not json at all', False),
        ('', False),
    ]

    passed = 0
    for i, (input_str, should_succeed) in enumerate(cases):
        try:
            result = parse_json_response(input_str)
            if should_succeed:
                assert isinstance(result, dict), f"Expected dict, got {type(result)}"
                passed += 1
            else:
                _fail(f"{name} case {i}", "Should have raised but didn't")
                return
        except Exception:
            if not should_succeed:
                passed += 1
            else:
                _fail(f"{name} case {i}", f"Unexpected failure on: {input_str[:50]}")
                return

    _pass(name, f"{passed}/{len(cases)} cases passed")


# ─── Test 2: scrape_listing ──────────────────────────────────────

def test_scrape_listing():
    """Test scraping the first listing page of TUNEPS (requires internet + scrapling)."""
    from ai.src.agents.scrapper.services.scraper_service import scrape_listing

    name = "scrape_listing"
    try:
        tenders = scrape_listing()

        print(f"\n{'='*60}")
        print(f"  Scraped {len(tenders)} tenders from listing page")
        print(f"{'='*60}")

        if not tenders:
            _fail(name, "No tenders found — check selectors or page structure")
            return

        # Print first 3 tenders as sample
        for i, t in enumerate(tenders[:3]):
            print(f"\n  --- Tender {i+1} ---")
            print(f"  N° A.O:    {t.get('tender_number', 'MISSING')}")
            print(f"  Buyer:     {t.get('buyer', 'MISSING')[:60]}")
            print(f"  Date:      {t.get('pub_date', 'MISSING')}")
            print(f"  Subject:   {t.get('subject', 'MISSING')[:80]}")
            print(f"  Deadline:  {t.get('deadline', 'MISSING')}")
            print(f"  Detail URL:{t.get('detail_url', 'MISSING')}")

        if len(tenders) > 3:
            print(f"\n  ... and {len(tenders) - 3} more tenders")

        _pass(name, f"{len(tenders)} tenders found")

    except Exception as e:
        _fail(name, e)


# ─── Test 3: scrape_detail ───────────────────────────────────────

def test_scrape_detail():
    """Test scraping a single detail page (requires internet + scrapling)."""
    from ai.src.agents.scrapper.services.scraper_service import scrape_listing, scrape_detail

    name = "scrape_detail"
    try:
        # First get a listing to find a detail URL
        tenders = scrape_listing()
        detail_url = None
        for t in tenders:
            if t.get("detail_url"):
                detail_url = t["detail_url"]
                break

        if not detail_url:
            _fail(name, "No detail URL found in listing — can't test detail scrape")
            return

        print(f"\n  Scraping detail page: {detail_url}")
        detail = scrape_detail(detail_url)

        print(f"\n{'='*60}")
        print(f"  Detail page results:")
        print(f"{'='*60}")

        if "error" in detail:
            _fail(name, f"Detail scrape returned error: {detail['error']}")
            return

        fields = detail.get("fields", {})
        print(f"  Extracted {len(fields)} key-value fields:")
        for k, v in list(fields.items())[:10]:
            print(f"    {k}: {v[:80] if v else 'empty'}")

        if len(fields) > 10:
            print(f"    ... and {len(fields) - 10} more fields")

        has_text = bool(detail.get("full_text", "").strip())
        print(f"  Full text extracted: {'Yes' if has_text else 'No'}")

        _pass(name, f"{len(fields)} fields extracted")

    except Exception as e:
        _fail(name, e)


# ─── Test 4: scrape_and_persist ──────────────────────────────────

def test_scrape_and_persist():
    """Test full scrape pipeline with DB persistence (requires internet + DB)."""
    from ai.src.agents.scrapper.services.scraper_service import scrape_and_persist

    name = "scrape_and_persist"
    db = _get_db()
    try:
        result = scrape_and_persist(db)

        print(f"\n{'='*60}")
        print(f"  Scrape & Persist results:")
        print(f"{'='*60}")
        print(f"  Total scraped: {result['total_scraped']}")
        print(f"  New:           {result['new']}")
        print(f"  Skipped:       {result['skipped']}")

        _pass(name, f"new={result['new']}, skipped={result['skipped']}")

    except Exception as e:
        _fail(name, e)
    finally:
        db.close()


# ─── Test 5: call_llm ────────────────────────────────────────────

def test_call_llm():
    """Test LLM API connection with a simple prompt (requires OpenAI key)."""
    from ai.src.agents.scrapper.services.llm_service import call_llm

    name = "call_llm"
    try:
        response = call_llm("Reply with exactly: {\"status\": \"ok\"}")

        print(f"\n  LLM response: {response[:200]}")

        if "ok" in response.lower():
            _pass(name, "LLM responded correctly")
        else:
            _pass(name, f"LLM responded (unexpected content): {response[:100]}")

    except Exception as e:
        _fail(name, e)


# ─── Test 6: normalize_single ────────────────────────────────────

def test_normalize_single():
    """Grab one raw_tender from DB, normalize via LLM, print result (requires DB + OpenAI)."""
    from ai.src.agents.scrapper.db.models import RawTender
    from ai.src.agents.scrapper.services.normalization_service import normalize_tender

    name = "normalize_single"
    db = _get_db()
    try:
        raw = db.query(RawTender).first()
        if not raw:
            _fail(name, "No raw_tenders in DB — run test_scrape_and_persist first")
            return

        print(f"\n  Normalizing tender: {raw.tender_number}")
        print(f"  Raw JSON: {json.dumps(raw.raw_json or {}, ensure_ascii=False, indent=2)[:300]}")

        result = normalize_tender(raw)

        print(f"\n{'='*60}")
        print(f"  Normalized result:")
        print(f"{'='*60}")
        print(json.dumps(result, ensure_ascii=False, indent=2))

        _pass(name, f"tender {raw.tender_number} normalized")

    except Exception as e:
        _fail(name, e)
    finally:
        db.close()


# ─── Test 7: normalize_and_persist_all ───────────────────────────

def test_normalize_all():
    """Full normalization pipeline on all pending raw_tenders (requires DB + OpenAI)."""
    from ai.src.agents.scrapper.services.normalization_service import normalize_and_persist_all

    name = "normalize_and_persist_all"
    db = _get_db()
    try:
        result = normalize_and_persist_all(db)

        print(f"\n{'='*60}")
        print(f"  Normalize All results:")
        print(f"{'='*60}")
        print(f"  Total pending:  {result['total_pending']}")
        print(f"  Normalized:     {result['normalized']}")
        print(f"  Failed:         {result['failed']}")

        _pass(name, f"normalized={result['normalized']}, failed={result['failed']}")

    except Exception as e:
        _fail(name, e)
    finally:
        db.close()


# ─── Test 8: date_parsing ────────────────────────────────────────

def test_date_parsing():
    """Test date/datetime parsing helpers (pure logic, no deps)."""
    from ai.src.agents.scrapper.services.normalization_service import _parse_date, _parse_datetime

    name = "date_parsing"
    passed = 0

    # Date tests
    date_cases = [
        ("2025-03-15", True),
        ("not-a-date", False),
        ("", False),
        (None, False),
    ]

    for val, should_succeed in date_cases:
        result = _parse_date(val)
        if should_succeed and result is not None:
            passed += 1
        elif not should_succeed and result is None:
            passed += 1
        else:
            _fail(f"{name} _parse_date('{val}')", f"Expected {'success' if should_succeed else 'None'}, got {result}")
            return

    # Datetime tests
    dt_cases = [
        ("2025-03-15T14:30:00", True),
        ("2025-03-15 14:30:00", True),
        ("2025-03-15T14:30", True),
        ("garbage", False),
        ("", False),
        (None, False),
    ]

    for val, should_succeed in dt_cases:
        result = _parse_datetime(val)
        if should_succeed and result is not None:
            passed += 1
        elif not should_succeed and result is None:
            passed += 1
        else:
            _fail(f"{name} _parse_datetime('{val}')", f"Expected {'success' if should_succeed else 'None'}, got {result}")
            return

    total = len(date_cases) + len(dt_cases)
    _pass(name, f"{passed}/{total} cases passed")


# ─── Main ────────────────────────────────────────────────────────

TESTS = {
    "parse_json": test_parse_json,
    "scrape_listing": test_scrape_listing,
    "scrape_detail": test_scrape_detail,
    "scrape_and_persist": test_scrape_and_persist,
    "call_llm": test_call_llm,
    "normalize_single": test_normalize_single,
    "normalize_all": test_normalize_all,
    "date_parsing": test_date_parsing,
}

# Recommended execution order (pure logic first, then network, then DB, then LLM)
TEST_ORDER = [
    "parse_json",
    "date_parsing",
    "scrape_listing",
    "scrape_detail",
    "call_llm",
    "scrape_and_persist",
    "normalize_single",
    "normalize_all",
]


def main():
    parser = argparse.ArgumentParser(description="TUNEPS Scrapper — Backend Test Runner")
    parser.add_argument(
        "--test",
        choices=list(TESTS.keys()) + ["all"],
        default="all",
        help="Which test to run (default: all)",
    )
    args = parser.parse_args()

    print(f"\n{'='*60}")
    print(f"  TUNEPS Scrapper — Backend Test Runner")
    print(f"{'='*60}\n")

    if args.test == "all":
        for test_name in TEST_ORDER:
            print(f"\n{'─'*60}")
            print(f"  Running: {test_name}")
            print(f"{'─'*60}")
            TESTS[test_name]()
    else:
        TESTS[args.test]()

    print(f"\n{'='*60}")
    print(f"  Done!")
    print(f"{'='*60}\n")


if __name__ == "__main__":
    main()
