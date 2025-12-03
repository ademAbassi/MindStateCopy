import os
from dotenv import load_dotenv
from agent import DataCollectionAgent

load_dotenv()

API_KEY = os.getenv("OPENAI_API_KEY_MARKET_ANALYSIS_AGENT")
MODEL = "gpt-4.1-mini"

CSV_PATH = os.getenv("CSV_PATH", "collected_data.csv")
NB_RESULTS = int(os.getenv("NB_RESULTS", 7))


def main():
    print("\n💬 Entrez votre requête / Enter your query :")
    query = input("> ").strip()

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
