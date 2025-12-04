import os
from dotenv import load_dotenv
from agent import DataCollectionAgent

# Charger les variables d'environnement (.env)
load_dotenv()


API_KEY = os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT")

MODEL = "gpt-4.1-mini"   

CSV_PATH = "C:/Users/msi/app/ai/src/agents/insight_agent/collected_data.csv"

# Nombre de résultats web à récupérer par recherche
NB_RESULTS = 7


def main():
    if not API_KEY:
        print("❌ OPENAI_API_KEY_MARKET_ANALYSIS_AGENT is not set in .env")
        return

    print("\n💬 Entrez votre requête / Enter your query :")
    query = input("> ").strip()

    if not query:
        print("❌ No input provided.")
        return

    agent = DataCollectionAgent(
        api_key=API_KEY,
        model_name=MODEL,
        csv_path=CSV_PATH,
        num_results=NB_RESULTS
    )

    print("\n⏳ Traitement...\n")
    output = agent.run(query)

    print("\n📄 RÉSULTAT FINAL")
    print("------------------------------")
    print(output)
    print("\n✅ Terminé.")


if __name__ == "__main__":
    main()
