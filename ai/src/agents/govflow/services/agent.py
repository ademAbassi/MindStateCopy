

import os
import json
import re
from pathlib import Path
from dotenv import load_dotenv

from ai.src.agents.govflow.services.extraction_service import ExtractionService
from ai.src.agents.govflow.services.llm_service import llm_service
from ai.src.agents.govflow.services.file_service import GovflowFileService
from ai.src.agents.govflow.services.conversational_agent import ConversationalGovFlowAgent
from ai.src.agents.govflow.db.db_utils import save_raw_document, save_analysis, save_analysis_task
from ai.src.data.db import engine

load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")


class GovFlowAgentService:

    def __init__(self):
        self.extractor = ExtractionService()
        self.llm = llm_service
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

    # ======================================================
    #                 MAIN ANALYSIS PIPELINE
    # ======================================================
    def analyze_document(self, file_path: str):
        print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

        try:
            # ----------------------------------------------------
            # 1. Upload to MinIO
            upload_response = self.file_service.upload_to_storage(file_path)
            file_url = upload_response["file_url"]
            print(f"[Upload] File uploaded to MinIO: {file_url}")

            # ----------------------------------------------------
            # 2. Extract raw text
            raw_text = self.extractor.extract_text(file_path)
            # print("raw_text", raw_text)

            # ----------------------------------------------------
            # 3. Save raw document (but NOT analysis)
            document_id = save_raw_document(file_path, raw_text)

            # ----------------------------------------------------
            # 4. Create agent with SQL memory + raw_text
            agent = ConversationalGovFlowAgent(
                raw_text=raw_text,
                engine=engine,
                session_id=f"doc_{document_id}"
            )

            # ----------------------------------------------------
            # 5. Interactive pipeline 
            
            analysis_data = agent.run_pipeline_interactive()

            print("\n📊 FINAL PROPOSED ANALYSIS:")
            print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

            # ----------------------------------------------------
            # 6. Confirmation to save
            # ----------------------------------------------------
            # confirm = input("\n💾 Save this analysis to the database? (yes/no): ").strip().lower()

            # if confirm == "yes":
            #     save_analysis(document_id, analysis_data)
            #     print("✅ Analysis saved in PostgreSQL.")
            # else:
            #     print("❌ Analysis NOT saved.")

            return {
                "document_id": document_id,
                "analysis": analysis_data,
                "status": "completed"
            }

        except Exception as e:
            print(f"[ERROR] Analysis failed for {file_path}: {e}")
            return None
    
    # ======================================================
    # Analyzes the document based on the task given by the user.
    # ======================================================
    
    def analyze_document_task(self, file_path: str, user_query: str):
    
            print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

            try:
                # ----------------------------------------------------
                # 1. Upload to MinIO
                # ----------------------------------------------------
                upload_response = self.file_service.upload_to_storage(file_path)
                file_url = upload_response["file_url"]
                print(f"[Upload] File uploaded to MinIO: {file_url}")

                # ----------------------------------------------------
                # 2. Extract raw text
                # ----------------------------------------------------
                raw_text = self.extractor.extract_text(file_path)
                # print("raw_text", raw_text)

                # ----------------------------------------------------
                # 3. Save raw document (but NOT analysis)
                # ----------------------------------------------------
                document_id = save_raw_document(file_path, raw_text)

                # ----------------------------------------------------
                # 4. Create agent with SQL memory + raw_text
                # ----------------------------------------------------
                agent = ConversationalGovFlowAgent(
                    raw_text=raw_text,
                    engine=engine,
                    session_id=f"doc_{document_id}"
                )

                # ----------------------------------------------------
                # 5. Pass the user query to the agent's run method
                # ----------------------------------------------------
                analysis_data = agent.run(user_query)

                # Print the analysis data
                print("\n📊 FINAL PROPOSED ANALYSIS:")
                print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

                # Return relevant data as a dictionary
                return {
                    "document_id": document_id,
                    "analysis_data": analysis_data,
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

    base_path = r"ai/src/agents/govflow/data"
    test_files = [
        "Resume-Nourhene-Badreddine(22).pdf",
        "test1.docx",
        "test.txt"
    ]
    user_query = "Quel est le résumé de ce document ?"
    for name in test_files:
        full_path = os.path.join(base_path, name)

        if os.path.exists(full_path):
            # agent_service.analyze_document(full_path)
            result = agent_service.analyze_document(full_path, user_query)

            # ----------------------------------------------------
            # 6. Confirmation to save
            # ----------------------------------------------------
            if result:
                print("\n📊 FINAL PROPOSED ANALYSIS:")
                print(json.dumps(result['analysis_data'], indent=2, ensure_ascii=False))
                
                confirm = input("\n💾 Save this analysis to the database? (yes/no): ").strip().lower()

                if confirm == "yes":
                    # Save analysis to database using the returned result
                    save_analysis_task(result['document_id'], result['analysis_data'])
                    print("✅ Analysis saved in PostgreSQL.")
                else:
                    print("❌ Analysis NOT saved.")
           
        else:
            print(f"[File not found] {full_path}")
            
            

# import os
# import json
# import re
# from pathlib import Path
# from dotenv import load_dotenv

# from ai.src.agents.govflow.services.extraction_service import ExtractionService
# from ai.src.agents.govflow.services.llm_service import llm_service
# # from ai.src.agents.govflow.prompts import get_prompt
# from ai.src.agents.govflow.db.db_utils import save_raw_document, save_analysis
# from ai.src.agents.govflow.services.file_service import GovflowFileService
# from ai.src.agents.govflow.prompts import Prompt
# # Charge .env
# load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")


# class GovFlowAgentService:

#     def __init__(self):
#         self.extractor = ExtractionService()
#         self.llm = llm_service
#         self.prompt_template = Prompt
#         self.file_service = GovflowFileService() 

#     #    PARSE JSON TOOL
#     def _clean_json_output(self, raw_output: str):
#         try:
#             match = re.search(r"\{.*\}", raw_output, re.DOTALL)
#             cleaned = match.group(0) if match else raw_output

#             cleaned = (
#                 cleaned.replace("```json", "")
#                 .replace("```", "")
#                 .strip()
#             )
#             return json.loads(cleaned)

#         except Exception as e:
#             print("[PARSE ERROR] Output from LLM was:")
#             print(raw_output)
#             raise e

    
#     #         MAIN FUNCTION
    
#     def analyze_document(self, file_path: str):
#         print(f"\n[GovFlowAgent] Analyse du fichier : {file_path}")

#         try:
            
#             # 1. Upload file to MinIO
#             print(f"[Upload] Uploading file {file_path} to MinIO...")
#             upload_response = self.file_service.upload_to_storage(file_path)
#             file_url = upload_response["file_url"]
#             print(f"[Upload] File uploaded to MinIO with URL: {file_url}")
            
            
#             # 1. Extraction via services
            
#             raw_text = self.extractor.extract_text(file_path)

        

#             # 2. Save raw document
#             document_id = save_raw_document(file_path, raw_text)
            
            
#             # 4️ Classification
#             classify_prompt = Prompt.classify_document(raw_text)
#             classification_raw = self.llm.call(classify_prompt)
#             classification = self._clean_json_output(classification_raw)
            
            
            

#             # 5️ Extraction des informations clés
#             extract_prompt = Prompt.extract_key_information(raw_text)
#             key_info_raw = self.llm.call(extract_prompt)
#             key_info = self._clean_json_output(key_info_raw)
            

#             # 6️ Résumé
#             summarize_prompt = Prompt.summarize_document(raw_text)
#             summary_raw = self.llm.call(summarize_prompt)
#             summary = self._clean_json_output(summary_raw)
            

            
#             # 7️ Fusionner les résultats pour correspondre au modèle DocumentAnalysis
#             analysis_data = {
#                 "type_document": classification.get("document_type"),
#                 "auteur": classification.get("author"),
#                 "service_concerne": classification.get("relevant_department"),
#                 "date": key_info.get("date"),
#                 "informations_cles": key_info,  
#                 "resume": summary.get("global_summary"),
#             }
            
            
#             # analysis_data = {
#             #     "type_document": classification.get("document_type"),
#             #     "author": classification.get("author"),
#             #     "relevant_department": classification.get("relevant_department"),

#             #     "date": key_info.get("date"),
#             #     "key_information": key_info,

#             #     "summary": summary.get("global_summary"),
#             # }


            
        

#             # # 3. Compose prompt
#             # final_prompt = (
#             #     self.prompt_template
#             #     + "\n\n--- DOCUMENT CONTENT (first 4000 chars) ---\n"
#             #     + raw_text[:4000]
#             # )

#             # # 4. Call LLM
#             # ai_output = self.llm.call(final_prompt)

#             # # 5. Parse JSON
#             # analysis = self._clean_json_output(ai_output)

#             # 6. Save to DB
#             # save_analysis(document_id, analysis)

#             # print("\n Analyse terminée !")
#             # print(json.dumps(analysis, indent=2, ensure_ascii=False))
#             # return analysis
        
        
#            # 8️⃣ Sauvegarder l'analyse et récupérer l'objet avec ID
#             analysis_obj = save_analysis(document_id, analysis_data)

#             # Ajouter document_id et analysis_id dans le retour
#             analysis_data["id"] = analysis_obj.id
#             analysis_data["document_id"] = document_id

#             print("\n[Analyse terminée !]")
#             print(json.dumps(analysis_data, indent=2, ensure_ascii=False))
#             return analysis_data

#         except Exception as e:
#             print(f"[ERREUR] Analyse échouée pour {file_path} : {e}")
#             return None



# # Test direct

# if __name__ == "__main__":
#     agent = GovFlowAgentService()

#     base_path = r"ai/src/agents/govflow/data"
#     test_files = ["Resume-Nourhene-Badreddine(22).pdf", "test1.docx", "test.txt"]

#     for name in test_files:
#         full = os.path.join(base_path, name)
#         if os.path.exists(full):
#             print("full", full)
#             agent.analyze_document(full)
#         else:
#             print(f"[Fichier introuvable] {full}")


