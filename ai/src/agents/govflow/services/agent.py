
import os
import json
import re
from pathlib import Path
from dotenv import load_dotenv

from ai.src.agents.govflow.services.extraction_service import ExtractionService
from ai.src.agents.govflow.services.llm_service import llm_service
from ai.src.agents.govflow.prompts import get_prompt
from ai.src.agents.govflow.db.db_utils import save_raw_document, save_analysis

# Charge .env
load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")


class GovFlowAgentService:

    def __init__(self):
        self.extractor = ExtractionService()
        self.llm = llm_service
        self.prompt_template = get_prompt()

    #    PARSE JSON TOOL
    def _clean_json_output(self, raw_output: str):
        try:
            match = re.search(r"\{.*\}", raw_output, re.DOTALL)
            cleaned = match.group(0) if match else raw_output

            cleaned = (
                cleaned.replace("```json", "")
                .replace("```", "")
                .strip()
            )
            return json.loads(cleaned)

        except Exception as e:
            print("[PARSE ERROR] Output from LLM was:")
            print(raw_output)
            raise e

    
    #         MAIN FUNCTION
    
    def analyze_document(self, file_path: str):
        print(f"\n[GovFlowAgent] Analyse du fichier : {file_path}")

        try:
            # 1. Extraction via services
            
            raw_text = self.extractor.extract_text(file_path)

        

            # 2. Save raw document
            document_id = save_raw_document(file_path, raw_text)
            
        

            # 3. Compose prompt
            final_prompt = (
                self.prompt_template
                + "\n\n--- DOCUMENT CONTENT (first 4000 chars) ---\n"
                + raw_text[:4000]
            )

            # 4. Call LLM
            ai_output = self.llm.call(final_prompt)

            # 5. Parse JSON
            analysis = self._clean_json_output(ai_output)

            # 6. Save to DB
            save_analysis(document_id, analysis)

            print("\n Analyse terminée !")
            print(json.dumps(analysis, indent=2, ensure_ascii=False))
            return analysis

        except Exception as e:
            print(f"[ERREUR] Analyse échouée pour {file_path} : {e}")
            return None



# Test direct

if __name__ == "__main__":
    agent = GovFlowAgentService()

    base_path = r"src/agents/govflow/data"
    test_files = ["Resume-Nourhene-Badreddine(22).pdf", "test1.docx", "test.txt"]

    for name in test_files:
        full = os.path.join(base_path, name)
        if os.path.exists(full):
            print("full", full)
            agent.analyze_document(full)
        else:
            print(f"[Fichier introuvable] {full}")
