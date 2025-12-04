

import os
import json
import re
from pathlib import Path
from dotenv import load_dotenv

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

    # ======================================================
    #                 MAIN ANALYSIS PIPELINE
    def analyze_document(self, file_path: str):
        print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

        try:
            
            # 1. Upload to MinIO
            upload_response = self.file_service.upload_to_storage(file_path)
            file_url = upload_response["file_url"]
            print(f"[Upload] File uploaded to MinIO: {file_url}")

           
            # 2. Extract raw text
            raw_text = self.extractor.extract_text(file_path)
            # print("raw_text", raw_text)

            
            # 3. Save raw document (but NOT analysis)
            document_id = save_raw_document(file_path, raw_text)

            
            # 4. Create agent with SQL memory + raw_text
            agent = ConversationalGovFlowAgent(
                raw_text=raw_text,
                engine=engine,
                session_id=f"doc_{document_id}"
            )

            
            # 5. Interactive pipeline 
            
            analysis_data = agent.run_pipeline_interactive()

            print("\n📊 FINAL PROPOSED ANALYSIS:")
            print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

            # ----------------------------------------------------
            # 6. Confirmation to save
        

            return {
                "document_id": document_id,
                "analysis": analysis_data,
                "status": "completed"
            }

        except Exception as e:
            print(f"[ERROR] Analysis failed for {file_path}: {e}")
            return None
    
    
    # Analyzes the document based on the task given by the user.
    
    
    def analyze_document_task(self, file_path: str, user_query: str):
    
            print(f"\n[GovFlowAgent] Analyzing file: {file_path}")

            try:
                
                # 1. Upload to MinIO
                
                upload_response = self.file_service.upload_to_storage(file_path)
                file_url = upload_response["file_url"]
                print(f"[Upload] File uploaded to MinIO: {file_url}")

                
                # 2. Extract raw text
                
                raw_text = self.extractor.extract_text(file_path)
                
                # 3. Save raw document 
                
                document_id = save_raw_document(file_path, raw_text)

                
                # 4. Create agent with SQL memory + raw_text
                
                agent = ConversationalGovFlowAgent(
                    raw_text=raw_text,
                    engine=engine,
                    session_id=f"doc_{document_id}"
                )
                
                print("user_query", user_query)
                
                # 5. Pass the user query to the agent's run method
               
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

    # base_path = r"ai/src/agents/govflow/data/"
    base_path =""
    ventes_path = input(" Chemin du fichier VENTES : ").strip().strip('"')
    achats_dir  = input("Dossier contenant les ACHATS : ").strip().strip('"')
    test_files = achats_dir
    
 
    
    user_query = "Classify this file"
    for name in test_files:
        # full_path = test_files
        full_path = os.path.join(base_path,name)

        if os.path.exists(full_path):
            # agent_service.analyze_document(full_path)
            result = agent_service.analyze_document_task(full_path, user_query) 
            #result = agent_service.analyze_document(full_path, user_query)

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
            
            

