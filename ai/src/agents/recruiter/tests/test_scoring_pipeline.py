# ai/src/agents/recruiter/tests/test_scoring_pipeline.py
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from ai.src.agents.recruiter.config.settings import settings
from ai.src.agents.recruiter.db.models import CV, JobDescription
from ai.src.agents.recruiter.services.llm_service import llm_service
from ai.src.agents.recruiter.services.scoring import Scoring

engine = create_engine(settings.DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
session = SessionLocal()


def main():
    print("⚙️  Starting real scoring pipeline tests...")

    # 1️⃣ fetch an existing categorized CV
    cv = session.query(CV).order_by(CV.id.desc()).first()
    if not cv:
        raise RuntimeError("❌ No CV found. Run cv_categorization_service tests first.")

    # 2️⃣ fetch existing normalized job descriptions
    opportunities = session.query(JobDescription).all()
    if not opportunities:
        raise RuntimeError("❌ No job descriptions found. Run opportunity_normalization_service tests first.")

    # 3️⃣ build lightweight dicts for prompt
    opp_dicts = []
    for opp in opportunities:
        opp_dicts.append({
            "id": opp.id,
            "title": opp.category_specific or opp.file_path,
            "description": opp.raw_text,
            "company_name": getattr(opp, "company_name", "Unknown")
        })

    cv_analysis = {
        "catégorie_globale": cv.category_global,
        "catégorie_spécifique": cv.category_specific,
        "compétences_principales": cv.competences_principales,
        "compétences_périphériques": cv.competences_peripheriques,
        "séniorité": cv.seniorite,
        "secteur_experience": cv.secteur_experience
    }

    print(f"📄 Using CV id={cv.id}, category={cv.category_specific}")
    print(f"💼 Found {len(opp_dicts)} opportunities to score")

    # 4️⃣ run scoring
    service = Scoring(session, llm_service)
    results = service.score_cv_against_opportunities(
        cv_analysis=cv_analysis,
        cv_category=cv.category_global or cv.category_specific,
        opportunities=opp_dicts,
        cv_id=cv.id,
    )

    # 5️⃣ display results
    print(f"\n✅ Stored {len(results)} matches:")
    for m in results:
        print(f" - JD {m.jd_id}: global={m.score_global} | category={m.category_match_score} | reco={m.recommendation}")


if __name__ == "__main__":
    main()
