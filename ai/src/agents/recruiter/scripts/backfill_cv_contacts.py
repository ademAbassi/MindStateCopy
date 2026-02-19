# ai/src/agents/recruiter/scripts/backfill_cv_contacts.py
"""
One-time migration script to backfill email, name, and phone for existing CVs.

Usage:
    # Dry run (preview only)
    python -m ai.src.agents.recruiter.scripts.backfill_cv_contacts --dry-run

    # Execute for real
    python -m ai.src.agents.recruiter.scripts.backfill_cv_contacts

    # With batch limit
    python -m ai.src.agents.recruiter.scripts.backfill_cv_contacts --limit 100
"""
import argparse
import json
import time
import sys
from sqlalchemy.orm import Session

from ai.src.data.db import SessionLocal
from ai.src.agents.recruiter.db.models import CV
from ai.src.agents.recruiter.services.llm_service import LLMService
from ai.src.agents.recruiter.utils.logger import log


# Lightweight prompt for contact extraction only
CONTACT_EXTRACTION_PROMPT = """
Extract contact information from this CV text. Return ONLY valid JSON, nothing else:

{{"email": "candidate email or null", "name": "full name or null", "phone": "phone number or null"}}

CV Text:
{raw_text}
"""


def extract_contacts(llm: LLMService, raw_text: str) -> dict:
    """Extract email, name, phone from CV text using LLM."""
    # Truncate to first 3000 chars (contact info is usually at the top)
    truncated_text = raw_text[:3000] if len(raw_text) > 3000 else raw_text
    
    prompt = CONTACT_EXTRACTION_PROMPT.format(raw_text=truncated_text)
    
    try:
        result = llm.call_llm_json(prompt)
        return {
            "email": result.get("email"),
            "name": result.get("name"),
            "phone": result.get("phone")
        }
    except Exception as e:
        log.error(f"LLM extraction failed: {e}")
        return {"email": None, "name": None, "phone": None}


def get_cvs_to_update(db: Session, limit: int = None) -> list:
    """Get CVs where any contact field is NULL."""
    query = db.query(CV).filter(
        (CV.email.is_(None)) | (CV.name.is_(None)) | (CV.phone.is_(None))
    )
    
    if limit:
        query = query.limit(limit)
    
    return query.all()


def backfill_cv(db: Session, llm: LLMService, cv: CV, dry_run: bool) -> dict:
    """Extract and update contact info for a single CV."""
    contacts = extract_contacts(llm, cv.raw_text)
    
    updated_fields = []
    
    if cv.email is None and contacts["email"]:
        if not dry_run:
            cv.email = contacts["email"]
        updated_fields.append(f"email={contacts['email']}")
    
    if cv.name is None and contacts["name"]:
        if not dry_run:
            cv.name = contacts["name"]
        updated_fields.append(f"name={contacts['name']}")
    
    if cv.phone is None and contacts["phone"]:
        if not dry_run:
            cv.phone = contacts["phone"]
        updated_fields.append(f"phone={contacts['phone']}")
    
    if not dry_run and updated_fields:
        db.commit()
    
    return {
        "cv_id": cv.id,
        "updated": updated_fields,
        "contacts": contacts
    }


def run_backfill(dry_run: bool = False, limit: int = None, delay: float = 0.5):
    """Main backfill process."""
    log.info("=" * 60)
    log.info(f"CV Contact Backfill Script {'[DRY RUN]' if dry_run else ''}")
    log.info("=" * 60)
    
    db = SessionLocal()
    llm = LLMService()
    
    try:
        cvs = get_cvs_to_update(db, limit)
        total = len(cvs)
        
        if total == 0:
            log.info("✅ No CVs need updating. All contact fields are populated.")
            return
        
        log.info(f"Found {total} CVs to process")
        
        success_count = 0
        error_count = 0
        
        for i, cv in enumerate(cvs, 1):
            try:
                result = backfill_cv(db, llm, cv, dry_run)
                
                if result["updated"]:
                    success_count += 1
                    log.info(f"[{i}/{total}] CV #{cv.id} - Updated: {', '.join(result['updated'])}")
                else:
                    log.info(f"[{i}/{total}] CV #{cv.id} - No new data found")
                
                # Rate limiting
                if delay > 0 and i < total:
                    time.sleep(delay)
                    
            except Exception as e:
                error_count += 1
                log.error(f"[{i}/{total}] CV #{cv.id} - ERROR: {e}")
                continue
        
        # Summary
        log.info("=" * 60)
        log.info("SUMMARY")
        log.info("=" * 60)
        log.info(f"Total processed: {total}")
        log.info(f"Successfully updated: {success_count}")
        log.info(f"Errors: {error_count}")
        log.info(f"Mode: {'DRY RUN (no changes saved)' if dry_run else 'LIVE'}")
        
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description="Backfill CV contact information")
    parser.add_argument("--dry-run", action="store_true", help="Preview without saving changes")
    parser.add_argument("--limit", type=int, default=None, help="Max CVs to process")
    parser.add_argument("--delay", type=float, default=0.5, help="Delay between API calls (seconds)")
    
    args = parser.parse_args()
    
    run_backfill(dry_run=args.dry_run, limit=args.limit, delay=args.delay)


if __name__ == "__main__":
    main()
