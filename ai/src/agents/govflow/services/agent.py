

import os
import json
import re
from pathlib import Path
from dotenv import load_dotenv
from ai.src.agents.govflow.prompts import Prompt
from ai.src.agents.govflow.services.conversational_agent import ConversationalGovFlowAgent
from ai.src.agents.govflow.services.cross_table_service import CrossTableService
from ai.src.agents.govflow.services.extraction_service import ExtractionService
from ai.src.agents.govflow.services.llm_service import llm_service
from ai.src.agents.govflow.services.file_service import GovflowFileService
from ai.src.agents.govflow.db.db_utils import save_raw_document, save_analysis, save_analysis_task
from ai.src.data.db import engine

load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")


class GovFlowAgentService:

    def __init__(self):
        self.extractor = ExtractionService()
        self.llm = llm_service
        self.tax_service = CrossTableService()
        self.file_service = GovflowFileService()
    def _clean_json_output(self, raw_output: str):
        try:
            match = re.search(r"\{.*\}", raw_output, re.DOTALL)
            cleaned = match.group(0) if match else raw_output
            cleaned = cleaned.replace("```json", "").replace("```", "").strip()
            return json.loads(cleaned)
        except Exception as e:
            print("[PARSE ERROR] Raw LLM output was:")
            print(raw_output)
            raise e

    def _normalize_department(self, dept: str) -> str:
        """
        Force dept à être exactement:
        Administrative | Fiscal & Accounting | HR | Other
        """
        if not dept:
            return "Other"

        d = str(dept).strip().lower()

        mapping = {
            "administrative": "Administrative",
            "admin": "Administrative",
            "fiscal": "Fiscal & Accounting",
            "fiscal & accounting": "Fiscal & Accounting",
            "fiscal and accounting": "Fiscal & Accounting",
            "finance": "Fiscal & Accounting",
            "accounting": "Fiscal & Accounting",
            "hr": "HR",
            "human resources": "HR",
            "ressources humaines": "HR",
            "other": "Other",
            "autre": "Other",
        }

        return mapping.get(d, "Other")

    # ======================================================
    #                 MAIN ANALYSIS PIPELINE
    def analyze_document(self, file_path: str):
        print(f"\n[GovFlowAgent] Analyzing file: {file_path}")
        try:
            # 1. Extract raw text
            raw_text = self.extractor.extract_text(file_path)
            # 2. Save raw document
            document_id = save_raw_document(file_path, raw_text)
            # 3. Create agent
            agent = ConversationalGovFlowAgent(
                raw_text=raw_text,
                engine=engine,
                session_id=f"doc_{document_id}"
            )
            # 4. Run interactive pipeline (classification inside)
            analysis_data = agent.run_pipeline_interactive()

            print("\n FINAL PROPOSED ANALYSIS:")
            print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

            # 5. Get department & normalize
            dept = self._normalize_department(analysis_data.get("service_concerne"))

            # 6. Upload to MinIO in correct folder
            upload_response = self.file_service.upload_to_storage(
                file_path,
                department=dept
            )
            file_url = upload_response["file_url"]
            print(f"[Upload] File uploaded to MinIO in '{dept}': {file_url}")

            return {
                "document_id": document_id,
                "analysis": analysis_data,
                "file_url": file_url,
                "minio_department": dept,
                "status": "completed"
            }

        except Exception as e:
            print(f"[ERROR] Analysis failed for {file_path}: {e}")
            return None

    # Analyzes the document based on the task given by the user.

    def analyze_document_task(self, file_path: str, user_query: str):
        print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

        try:
            # 1. Extract raw text
            raw_text = self.extractor.extract_text(file_path)

            # 2. Save raw document
            document_id = save_raw_document(file_path, raw_text)

            # 3. Create agent
            agent = ConversationalGovFlowAgent(
                raw_text=raw_text,
                engine=engine,
                session_id=f"doc_{document_id}"
            )

            print("user_query", user_query)

            # 4. Run task
            analysis_data = agent.run(user_query)

            print("\n📊 FINAL PROPOSED ANALYSIS:")
            print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

            # 5. Extract department depending on task output
            dept_raw = None
            if analysis_data.get("task") == "classification":
                dept_raw = analysis_data.get("result", {}).get("relevant_department")
            else:
                # si user_query ≠ classification, on relance une classification pour le routing
                cls = self.llm.call_llm_json(Prompt.classify_document(raw_text))
                dept_raw = cls.get("relevant_department")

            dept = self._normalize_department(dept_raw)

            # 6. Upload to MinIO
            upload_response = self.file_service.upload_to_storage(
                file_path,
                department=dept
            )
            file_url = upload_response["file_url"]
            print(f"[Upload] File uploaded to MinIO in '{dept}': {file_url}")
            return {
                "document_id": document_id,
                "analysis_data": analysis_data,
                "file_url": file_url,
                "minio_department": dept,
                "status": "completed"
            }

        except Exception as e:
            print(f"[ERROR] Analysis failed for {file_path}: {e}")
            return None



# ======================================================
#                     MAIN EXECUTION
# ======================================================
if __name__ == "__main__":

    agent_service = GovFlowAgentService()

    file_path = input("Chemin du fichier à analyser : ").strip().strip('"')

    if not os.path.exists(file_path):
        print(f"[File not found] {file_path}")
        raise SystemExit(1)

    # On force la tâche "classification"
    user_query = "Classify this file"

    result = agent_service.analyze_document_task(file_path, user_query)

    if result:
        print("\n📊 FINAL PROPOSED ANALYSIS:")
        print(json.dumps(result["analysis_data"], indent=2, ensure_ascii=False))

        confirm = input("\n💾 Save this analysis to the database? (yes/no): ").strip().lower()

        if confirm == "yes":
            save_analysis_task(result["document_id"], result["analysis_data"])
            print("✅ Analysis saved in PostgreSQL.")
        else:
            print("❌ Analysis NOT saved.")
            
            

