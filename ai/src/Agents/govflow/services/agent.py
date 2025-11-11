

from pathlib import Path
from langchain.agents import AgentExecutor
import json
import os
import re
from langchain_openai import ChatOpenAI
from langchain.tools import Tool
from ai.src.Agents.govflow.db.db_utils import save_analysis, save_raw_document
from ai.src.Agents.govflow.tools.docx_reader import extract_text_from_docx
from ai.src.Agents.govflow.tools.txt_reader import extract_text_from_txt
from ai.src.Agents.govflow.tools.ocr_utils import extract_text_from_pdf
from ai.src.Agents.govflow.tools.pdf_chat_reader import extract_text_with_chat
from ai.src.Agents.govflow.prompts import prompt
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from ai.src.Agents.govflow.db.models import Document, Base, DocumentAnalysis
from ai.src.Agents.govflow.config.settings import DATABASE_URL, OPENAI_API_KEY

def clean_json_output(output: str):
    """Nettoie le texte du modèle pour extraire le JSON valide."""
    try:
        match = re.search(r"\{.*\}", output, re.DOTALL)
        if match:
            cleaned = match.group(0)
        else:
            cleaned = output
        cleaned = cleaned.replace("```json", "").replace("```", "").strip()
        return json.loads(cleaned)
    except Exception as e:
        print("Erreur parsing JSON:", e)
        print("Texte brut reçu:\n", output)
        return None




engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
Base.metadata.create_all(bind=engine)



# load_dotenv()
# OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")




import os
from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")
 
 
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/mindstate")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_Govflow")


llm = ChatOpenAI(
    model="gpt-4o-mini",
    temperature=0,
    api_key=OPENAI_API_KEY
)


tools = [
    Tool(
        name="extract_text_from_pdf",
        func=extract_text_from_pdf,
        description="Extracts raw text from a PDF document (using OCR/pdfminer)."
    ),
    Tool(
        name="extract_text_with_chat",
        func=extract_text_with_chat,
        description="Extracts text directly from a PDF using the LLM (no OCR)"
    ),
    Tool(
        name="extract_text_from_docx",
        func=extract_text_from_docx,
        description="Extracts textual content from a Word (.docx) file."
    ),
    Tool(
        name="extract_text_from_txt",
        func=extract_text_from_txt,
        description="Reads and returns content from a .txt file."
    )
]




# agent = AgentExecutor(
#     llm=llm,
#     tools=tools,
#     prompt=prompt
# )

# executor = AgentExecutor.from_agent_and_tools(
#     agent=agent,
#     tools=tools,
#     verbose=True,
#     return_intermediate_steps=True
# )


# Use AgentExecutor directly
agent_executor = AgentExecutor(
    tools=tools,
    llm=llm,
    verbose=True,  # Enable verbose output
)

def analyze_document(file_path: str):
    print(f"\nAnalyse du fichier : {file_path}")
    try:
        
        if file_path.endswith(".pdf"):
            raw_text = extract_text_with_chat(file_path)
        elif file_path.endswith(".docx"):
            raw_text = extract_text_from_docx(file_path)
        elif file_path.endswith(".txt"):
            raw_text = extract_text_from_txt(file_path)
        else:
            raise ValueError("Format de fichier non pris en charge")

        
        document_id = save_raw_document(file_path, raw_text)

        
        result = agent_executor.invoke({
            "input": f"Analyse ce document et retourne le JSON structuré :\n{raw_text[:4000]}"
        })
        output = result["output"]

        
        json_data = clean_json_output(output)
        if not json_data:
            raise ValueError("Impossible d'analyser le JSON du modèle")

        
        save_analysis(document_id, json_data)

        print("\nAnalyse terminée et sauvegardée dans PostgreSQL !")
        print(json.dumps(json_data, indent=2, ensure_ascii=False))

    except Exception as e:
        print(f"[ERREUR] Analyse échouée pour {file_path}: {e}")





# def analyze_document(file_path: str):

#     print(f"\n Analyse du fichier : {file_path}")
#     try:
        
#         if file_path.endswith(".pdf"):
#             raw_text = extract_text_with_chat(file_path)
#         elif file_path.endswith(".docx"):
#             raw_text = extract_text_from_docx(file_path)
#         elif file_path.endswith(".txt"):
#             raw_text = extract_text_from_txt(file_path)
#         else:
#             raise ValueError("Format de fichier non pris en charge")

        
#         document_id = save_raw_document(file_path, raw_text)

        
#         result = executor.invoke({
#             "input": f"Analyse ce document et retourne le JSON structuré :\n{raw_text[:4000]}" 
#         })
#         output = result["output"]

        
#         json_data = clean_json_output(output)
#         if not json_data:
#             raise ValueError("Impossible d'analyser le JSON du modèle")

     
#         save_analysis(document_id, json_data)

#         print("\n Analyse terminée et sauvegardée dans PostgreSQL !")
#         print(json.dumps(json_data, indent=2, ensure_ascii=False))

#     except Exception as e:
#         print(f"[ERREUR] Analyse échouée pour {file_path}: {e}")


if __name__ == "__main__":
    
    base_path = r"C:/Users/NOURHENE/Documents/Projects/MINDSTATE/app/ai/src/Agents/govflow/data/"

    test_files = [
        "Resume-Nourhene-Badreddine(22).pdf",
        "test1.docx",
        "test.txt"
    ]

    for file_name in test_files:
        file_path = os.path.join(base_path, file_name)
        if os.path.exists(file_path):
            analyze_document(file_path)
        else:
            print(f"[Fichier introuvable] {file_path}")
