from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from ai.src.agents.recruiter.config.settings import settings
from ai.src.agents.recruiter.services.llm_service import llm_service
from ai.src.agents.recruiter.services.opportunity_normalization import OpportunityNormalization

engine = create_engine(settings.DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
session = SessionLocal()


fake_opportunity = """
MindState AI recherche un Data Engineer H/F pour rejoindre son pôle Data.
Votre mission : concevoir et maintenir des pipelines ETL sur AWS et Airflow,
assurer la qualité et la fiabilité des données, et collaborer avec les Data Scientists.
Compétences requises : Python, Airflow, AWS, SQL, CI/CD.
Profil : Confirmé / Senior. Poste basé à Tunis avec 2 jours de télétravail.
"""

def main():
    service = OpportunityNormalization(session, llm_service)
    resource_id = "jd-tests-001"
    job = service.normalize(fake_opportunity, resource_id)
    print(f"✅ Job normalized with id={job.id}")
    print(f"Category: {job.category_specific} | Stack: {job.stack_principal}")

if __name__ == "__main__":
    main()
