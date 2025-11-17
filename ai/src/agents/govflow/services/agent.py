
# src/agents/govflow/services/agent.py
# import os, json, re
# from pathlib import Path
# from dotenv import load_dotenv

# from langchain_openai import ChatOpenAI
# from langchain.agents import create_agent

# from ai.src.agents.govflow.tools.docx_reader import extract_text_from_docx
# from ai.src.agents.govflow.tools.txt_reader import extract_text_from_txt
# from ai.src.agents.govflow.tools.pdf_chat_reader import extract_text_with_chat
# from ai.src.agents.govflow.tools.ocr_utils import extract_text_from_pdf
# from ai.src.agents.govflow.prompts import get_prompt
# from ai.src.agents.govflow.db.db_utils import save_raw_document, save_analysis

# # Charger .env
# load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")
# OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_GOVFLOW")

# # LLM
# llm = ChatOpenAI(model="gpt-4o-mini", temperature=0, api_key=OPENAI_API_KEY)
# Tools
# tools = [
#     extract_text_from_pdf,
#     extract_text_from_docx,
#     extract_text_from_txt
# ]

# # Agent
# agent = create_agent(
#     model=llm,
#     tools=tools,
#     system_prompt=get_prompt()
# )

# # Utilitaire pour parser JSON
# def clean_json_output(output: str):
#     try:
#         match = re.search(r"\{.*\}", output, re.DOTALL)
#         cleaned = match.group(0) if match else output
#         cleaned = cleaned.replace("```json", "").replace("```", "").strip()
#         return json.loads(cleaned)
#     except Exception as e:
#         print("Erreur parsing JSON:", e)
#         print("Texte brut reçu:\n", output)
#         return None

# # Fonction principale
# def analyze_document(file_path: str):
#     print(f"\n Analyse du fichier : {file_path}")
#     try:
#         # Extraction du texte
#         if file_path.endswith(".pdf"):
#             raw_text = extract_text_from_pdf.run({"path": file_path})
#         elif file_path.endswith(".docx"):
#             raw_text = extract_text_from_docx.run({"path": file_path})
#         elif file_path.endswith(".txt"):
#             raw_text = extract_text_from_txt.run({"path": file_path})
#         else:
#             raise ValueError("Format non supporté")

        
#         document_id = save_raw_document(file_path, raw_text)

        
#         ai_message = agent.invoke({
#             "messages": [{
#                 "role": "user",
#                 "content": f"Analyze this document and return structured JSON:\n{raw_text[:4000]}"
#             }]
#         })

#         # Accéder correctement à 'content' dans la réponse
#         if "messages" in ai_message and len(ai_message["messages"]) > 0:
            
#             ai_output = ai_message["messages"][-1].content  

            
#             analysis_data = clean_json_output(ai_output)
#             if not analysis_data:
#                 raise ValueError("Impossible de parser la réponse JSON de l'agent.")

            
#             save_analysis(document_id, analysis_data)

#             print("\n Analyse terminée !")
#             print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

#         else:
#             raise ValueError("Aucun message AI trouvé dans la réponse.")

#     except Exception as e:
#         print(f"[ ERREUR ] Analyse échouée pour {file_path} : {e}")

# if __name__ == "__main__":
#     base_path = r"src/agents/govflow/data"
#     test_files = ["Resume-Nourhene-Badreddine(22).pdf", "test1.docx", "test.txt"]

#     for file_name in test_files:
#         file_path = os.path.join(base_path, file_name)
#         if os.path.exists(file_path):
#             analyze_document(file_path)
#         else:
#             print(f"[Fichier introuvable] {file_path}")




# import json
# import re
# import os
# from pathlib import Path
# from dotenv import load_dotenv

# from src.agents.govflow.services.extraction_service import ExtractionService
# from src.agents.govflow.services.llm_service import LLMService
# from src.agents.govflow.prompts import get_prompt
# from src.agents.govflow.db.db_utils import save_raw_document, save_analysis

# # Load environment variables
# load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")


# class GovFlowAgentService:

#     def __init__(self):
#         """Initialize the agent with required services."""
#         self.extractor = ExtractionService()
#         self.llm = LLMService()
#         self.prompt_template = get_prompt()
#          # ----------------------------------------------------
#     # Utility: Clean + force JSON
#     # ----------------------------------------------------
#     def _clean_json_output(self, output: str):
#         try:
#             match = re.search(r"\{.*\}", output, re.DOTALL)
#             cleaned = match.group(0) if match else output
#             cleaned = cleaned.replace("```json", "").replace("```", "").strip()
#             return json.loads(cleaned)
#         except Exception as e:
#             print("Erreur parsing JSON:", e)
#             print("Texte brut reçu:\n", output)
#             return None

#     # ----------------------------------------------------
#     # Main function — analyze any document
#     # ----------------------------------------------------
#     def analyze_document(self, file_path: str):
#         print(f"\n[GovFlowAgent] Analyse du fichier : {file_path}")

#         try:
#             # 1. Extract text via services
#             extracted_text = self.extractor.extract(file_path)

#             # 2. Save raw text (database)
#             document_id = save_raw_document(file_path, extracted_text)

#             # 3. Build final LLM prompt
#             final_prompt = (
#                 self.prompt_template
#                 + "\n\n--- DOCUMENT CONTENT (first 4000 chars) ---\n"
#                 + extracted_text[:4000]
#             )

#             # 4. Call LLM
#             llm_output = self.llm.call(final_prompt)

#             # 5. Parse JSON response
#             analysis_data = self._clean_json_output(llm_output)
#             if not analysis_data:
#                 raise ValueError("Impossible de parser la réponse JSON de l'agent.")

#             # 6. Save analysis to DB
#             save_analysis(document_id, analysis_data)

#             print("\n Analyse terminée !")
#             print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

#             return analysis_data

#         except Exception as e:
#             print(f"[ ERREUR ] Analyse échouée pour {file_path} : {e}")
#             return None


# # ----------------------------------------------------
# # Standalone test mode
# # ----------------------------------------------------
# if __name__ == "__main__":
#     agent = GovFlowAgentService()

#     base_path = r"src/agents/govflow/data"
#     test_files = ["Resume-Nourhene-Badreddine(22).pdf", "test1.docx", "test.txt"]

#     for f in test_files:
#         p = os.path.join(base_path, f)
#         if os.path.exists(p):
#             agent.analyze_document(p)
#         else:
#             print(f"[Fichier introuvable] {p}")




import os
import json
import re
from pathlib import Path
from dotenv import load_dotenv

from src.agents.govflow.services.extraction_service import ExtractionService
from src.agents.govflow.services.llm_service import llm_service
from src.agents.govflow.prompts import get_prompt
from src.agents.govflow.db.db_utils import save_raw_document, save_analysis

# Charge .env
load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")


class GovFlowAgentService:

    def __init__(self):
        self.extractor = ExtractionService()
        self.llm = llm_service
        self.prompt_template = get_prompt()

    # ------------------------------
    #    PARSE JSON TOOL
    # ------------------------------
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

    # ------------------------------
    #         MAIN FUNCTION
    # ------------------------------
    def analyze_document(self, file_path: str):
        print(f"\n[GovFlowAgent] Analyse du fichier : {file_path}")

        try:
            # 1. Extraction via services
            raw_text = self.extractor.extract(file_path)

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


# ------------------------------
# Test direct
# ------------------------------
if __name__ == "__main__":
    agent = GovFlowAgentService()

    base_path = r"src/agents/govflow/data"
    test_files = ["Resume-Nourhene-Badreddine(22).pdf", "test1.docx", "test.txt"]

    for name in test_files:
        full = os.path.join(base_path, name)
        if os.path.exists(full):
            agent.analyze_document(full)
        else:
            print(f"[Fichier introuvable] {full}")
