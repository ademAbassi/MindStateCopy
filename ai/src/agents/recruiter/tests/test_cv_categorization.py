# ai/src/agents/recruiter/tests/test_cv_categorization.py

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from ai.src.agents.recruiter.config.settings import settings
from ai.src.agents.recruiter.services.llm_service import llm_service
from ai.src.agents.recruiter.services.cv_categorization_service import CVCategorizationService

# ---------- SETUP ----------

engine = create_engine(settings.DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
session = SessionLocal()

# ---------- EXAMPLE CV ----------
fake_cv = {
    "first_name": "Yassine",
    "last_name": "Ben Ali",
    "experiences": [
        {"title": "Développeur Python", "company": "MindState AI", "years": 3, "skills": ["Python", "FastAPI", "SQLAlchemy"]},
        {"title": "Data Engineer", "company": "Talan", "years": 2, "skills": ["Airflow", "Spark", "AWS"]}
    ],
    "skills": ["Python", "FastAPI", "SQLAlchemy", "Airflow", "Spark", "AWS"],
    "education": [{"degree": "Master Informatique", "year": 2020}],
    "languages": ["Français", "Anglais"]
}

# ---------- RUN TEST ----------
def main():
    print("⚙️  Starting CV categorization test...")
    service = CVCategorizationService(session, llm_service)

    # Provide a dummy UUID for now (it will be generated in DB anyway)
    resource_id = "test-cv-123"

    cv = service.categorize(fake_cv, resource_id)
    print(f"✅ CV stored successfully with id={cv.id}")
    print(f"Category specific: {cv.category_specific}")
    print(f"Category global: {cv.category_global}")
    print(f"Compétences principales: {cv.competences_principales}")

if __name__ == "__main__":
    main()
