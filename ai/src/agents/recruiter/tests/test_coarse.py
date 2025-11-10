# ai/src/agents/recruiter/tests/test_coarse.py
from ai.src.agents.recruiter.services.coarse_filter import CoarseFilter
from ai.src.agents.recruiter.services.llm_service import llm_service


def main():
    print("⚙️  Starting CoarseFilterService tests...")
    service = CoarseFilter(llm_service)

    # ---------- TEST 1 : CV → Opportunities ----------
    fake_cv = {
        "Analyse": [{
            "catégorie_globale": "Data Engineer",
            "compétences_principales": ["Python", "Airflow", "AWS"]
        }]
    }

    fake_opps = [
        {"id": 1, "title": "Data Engineer", "description": "Python, Airflow, AWS, SQL"},
        {"id": 2, "title": "Frontend Developer", "description": "React, TypeScript, HTML"},
        {"id": 3, "title": "Data Analyst", "description": "SQL, PowerBI, Excel"},
    ]

    # Mocking LLM response for shortlist_opportunities
    service.llm.call_llm_json = lambda prompt: {"matches": [{"id": 1}, {"id": 3}]}

    opp_results = service.shortlist_opportunities(fake_cv, fake_opps)
    print(f"✅ Filtered opportunities for CV: {opp_results}")

    # ---------- TEST 2 : Opportunity → Profiles ----------
    fake_opportunity = {
        "title": "Backend Developer",
        "description": "Recherche un développeur Python confirmé pour APIs et microservices",
        "catégorie_globale": "Développeur Backend"
    }

    fake_profiles = [
        {"id": 11, "title": "Développeur Python", "category": "Développeur Backend"},
        {"id": 12, "title": "Data Engineer", "category": "Data"},
        {"id": 13, "title": "Frontend React Developer", "category": "Développeur Frontend"},
    ]

    # Mocking LLM response for shortlist_profiles
    service.llm.call_llm_json = lambda prompt: {"matches": [{"id": 11}]}

    prof_results = service.shortlist_profiles(fake_opportunity, fake_profiles)
    print(f"✅ Filtered profiles for Opportunity: {prof_results}")


if __name__ == "__main__":
    main()
