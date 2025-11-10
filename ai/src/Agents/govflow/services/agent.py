
# import json
# import os
# import re
# from dotenv import load_dotenv
# from langchain_openai import ChatOpenAI
# from langchain.agents import create_tool_calling_agent, AgentExecutor
# from langchain.prompts import ChatPromptTemplate
# from langchain.tools import Tool
# from datetime import datetime, timezone

# # === Import des outils ===
# from ai.src.Agents.govflow.docx_reader import extract_text_from_docx
# from ai.src.Agents.govflow.txt_reader import extract_text_from_txt
# from ai.src.Agents.govflow.ocr_utils import extract_text_from_pdf
# from ai.src.Agents.govflow.pdf_chat_reader import extract_text_with_chat

# from sqlalchemy import create_engine
# from sqlalchemy.orm import sessionmaker
# from ai.src.Agents.govflow.db.models import Document, Base, DocumentAnalysis


# load_dotenv()
# DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/mindstate")
# OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")


# engine = create_engine(DATABASE_URL)
# SessionLocal = sessionmaker(bind=engine)
# Base.metadata.create_all(bind=engine)



# def save_raw_document(file_path, raw_text):
#     """Sauvegarde le texte brut dans la table documents"""
#     session = SessionLocal()
#     doc = Document(
#         file_path=file_path,
#         raw_text=raw_text,
#         status="extracted",
#         created_at=datetime.now(timezone.utc)
#     )
#     session.add(doc)
#     session.commit()
#     session.refresh(doc)
#     session.close()
#     return doc.id


# def save_analysis(document_id, analysis_data):
    
#     session = SessionLocal()
#     analysis = DocumentAnalysis(
#         document_id=document_id,
#         type_document=analysis_data.get("type_document"),
#         auteur=analysis_data.get("auteur"),
#         date=analysis_data.get("date"),
#         informations_cles=json.dumps(analysis_data.get("informations_cles")),
#         resume=analysis_data.get("resume"),
#         service_concerne=analysis_data.get("service_concerne")
#     )
#     session.add(analysis)

#     doc = session.query(Document).get(document_id)
#     if doc:
#         doc.status = "analyzed"

#     session.commit()
#     session.close()






# llm = ChatOpenAI(
#     model="gpt-4o-mini",
#     temperature=0,
#     api_key=OPENAI_API_KEY
# )


# tools = [
#     Tool(
#         name="extract_text_from_pdf",
#         func=extract_text_from_pdf,
#         description="Extracts raw text from a PDF document (using OCR/pdfminer)."
#     ),
#     Tool(
#         name="extract_text_with_chat",
#         func=extract_text_with_chat,
#         description="Extracts text directly from a PDF using the LLM (no OCR)"
#     ),
#     Tool(
#         name="extract_text_from_docx",
#         func=extract_text_from_docx,
#         description="Extracts textual content from a Word (.docx) file."
#     ),
#     Tool(
#         name="extract_text_from_txt",
#         func=extract_text_from_txt,
#         description="Reads and returns content from a .txt file."
#     )
# ]



# prompt = ChatPromptTemplate.from_messages([
#     (
#         "system",
#         """Tu es un agent administratif intelligent pour un ministère.
#         Analyse le document suivant et retourne un JSON structuré :
#         {{
#         "type_document": "type du document (réclamation, note interne, rapport, etc.)",
#         "auteur": "nom ou service d'origine s'il est mentionné",
#         "date": "date si identifiable",
#         "informations_cles": "liste des éléments administratifs importants (numéro de dossier, référence, objet...)",
#         "resume": "résumé clair du document",
#         "service_concerne": "direction à qui ce document doit être transféré (ex: RH, Juridique, DG, Finances)"
#         }}"""
#             ),
#             ("placeholder", "{chat_history}"),
#             ("human", "{input}"),
#             ("placeholder", "{agent_scratchpad}")
#         ])


# def clean_json_output(output: str):
#     """Nettoie le texte du modèle pour extraire le JSON valide."""
#     try:
#         match = re.search(r"\{.*\}", output, re.DOTALL)
#         if match:
#             cleaned = match.group(0)
#         else:
#             cleaned = output
#         cleaned = cleaned.replace("```json", "").replace("```", "").strip()
#         return json.loads(cleaned)
#     except Exception as e:
#         print("Erreur parsing JSON:", e)
#         print("Texte brut reçu:\n", output)
#         return None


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

# agent = create_tool_calling_agent(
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


# if __name__ == "__main__":
#     base_path = r"C:\Users\NOURHENE\Desktop\app-main\ai\src\Agents\govflow\data"

#     test_files = [
#         "Resume-Nourhene-Badreddine(22).pdf",
#         "test1.docx",
#         "test.txt"
#     ]

#     for file_name in test_files:
#         file_path = os.path.join(base_path, file_name)
#         if os.path.exists(file_path):
#             analyze_document(file_path)
#         else:
#             print(f"[Fichier introuvable] {file_path}")





"""
GovFlow – AI Workflow Automation for Public Sector
---------------------------------------------------
Automatise la lecture, la classification, le résumé et le suivi des documents administratifs.
Stack :
- LangChain + OpenAI
- OCR (pdfminer + pytesseract)
- PostgreSQL via SQLAlchemy
- Docker (Postgres, Keycloak, Qdrant)
"""

import os
import json
import re
from dotenv import load_dotenv
from datetime import datetime, timezone
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from langchain_openai import ChatOpenAI
from langchain.agents import create_tool_calling_agent, AgentExecutor
from langchain.prompts import ChatPromptTemplate
from langchain.tools import Tool

# === Import des outils ===
from ai.src.Agents.govflow.Tools.docx_reader import extract_text_from_docx
from ai.src.Agents.govflow.Tools.txt_reader import extract_text_from_txt
from ai.src.Agents.govflow.Tools.ocr_utils import extract_text_from_pdf
from ai.src.Agents.govflow.Tools.pdf_chat_reader import extract_text_with_chat

# === Modèles SQLAlchemy ===
from ai.src.Agents.govflow.db.models import Document, DocumentAnalysis, Base

# === Configuration environnement ===
load_dotenv()
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/mindstate")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")

# === Connexion à PostgreSQL ===
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
Base.metadata.create_all(bind=engine)

# === Fonctions de persistance ===
def save_raw_document(file_path, raw_text):
    session = SessionLocal()
    doc = Document(
        file_path=file_path,
        raw_text=raw_text,
        status="extracted",
        created_at=datetime.now(timezone.utc)
    )
    session.add(doc)
    session.commit()
    session.refresh(doc)
    session.close()
    return doc.id


def save_analysis(document_id, analysis_data):
    session = SessionLocal()
    analysis = DocumentAnalysis(
        document_id=document_id,
        type_document=analysis_data.get("type_document"),
        auteur=analysis_data.get("auteur"),
        date=analysis_data.get("date"),
        informations_cles=json.dumps(analysis_data.get("informations_cles")),
        resume=analysis_data.get("resume"),
        service_concerne=analysis_data.get("service_concerne")
    )
    session.add(analysis)

    doc = session.query(Document).get(document_id)
    if doc:
        doc.status = "analyzed"

    session.commit()
    session.close()

# === Modèle IA ===
llm = ChatOpenAI(
    model="gpt-4o-mini",
    temperature=0,
    api_key=OPENAI_API_KEY
)

# === Définition des outils ===
tools = [
    Tool(
        name="extract_text_from_pdf",
        func=extract_text_from_pdf,
        description="Extracts raw text from a PDF document (using OCR/pdfminer)."
    ),
    Tool(
        name="extract_text_with_chat",
        func=extract_text_with_chat,
        description="Extracts text directly from a PDF using the LLM (no OCR)."
    ),
    Tool(
        name="extract_text_from_docx",
        func=extract_text_from_docx,
        description="Extracts text from a Word (.docx) file."
    ),
    Tool(
        name="extract_text_from_txt",
        func=extract_text_from_txt,
        description="Reads and returns content from a .txt file."
    )
]

# === Prompt principal ===
prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        """🧠 You are GovFlow – AI Workflow Automation for Public Sector.

🎯 Objective:
Automate document handling and dossier tracking for ministries and public organizations.

🧩 Technical Description:
You manage the full document workflow: reading → sorting → classification → summarization → transfer.
You extract key info (name, dossier number, document type, and status).
You create automatic notifications and update statuses (e.g. “Dossier #412 transferred to Direction Générale”).

⚙️ Stack:
Input: PDF / Word documents.
Processing: OCR + LangChain + automatic classification.
Output: Excel tables, summaries, and updated logs.

💰 Impact:
Reduce administrative time by 80%, improve traceability, ROI ×3.

Return a clean JSON with this structure:
{
  "type_document": "type du document (ex: note interne, rapport, correspondance...)",
  "auteur": "auteur ou service émetteur",
  "date": "date trouvée dans le document",
  "informations_cles": ["Dossier n°...", "Objet: ..."],
  "resume": "résumé clair et concis",
  "service_concerne": "direction cible (ex: RH, Finances, DG, Logistique)"
}
"""
    ),
    ("placeholder", "{chat_history}"),
    ("human", "{input}"),
    ("placeholder", "{agent_scratchpad}")
])

# === Création de l’agent ===
agent = create_tool_calling_agent(llm=llm, tools=tools, prompt=prompt)
executor = AgentExecutor.from_agent_and_tools(agent=agent, tools=tools, verbose=True, return_intermediate_steps=True)

# === Fonction utilitaire JSON ===
def clean_json_output(output: str):
    try:
        match = re.search(r"\{.*\}", output, re.DOTALL)
        if match:
            cleaned = match.group(0)
        else:
            cleaned = output
        cleaned = cleaned.replace("```json", "").replace("```", "").strip()
        return json.loads(cleaned)
    except Exception as e:
        print("⚠️ JSON parsing failed:", e)
        print("RAW OUTPUT:", output)
        return None

# === Fonction d’analyse principale ===
def analyze_document(file_path: str):
    print(f"\n📂 Analyse du fichier : {file_path}")
    try:
        if not os.path.exists(file_path):
            print(f"[❌ ERREUR] Fichier introuvable : {file_path}")
            return

        # --- Extraction du texte ---
        if file_path.endswith(".pdf"):
            raw_text = extract_text_from_pdf(file_path)
            if not raw_text or len(raw_text.strip()) < 50:
                print("[⚠️] pdfminer a échoué, fallback vers extract_text_with_chat()")
                raw_text = extract_text_with_chat(file_path)
        elif file_path.endswith(".docx"):
            raw_text = extract_text_from_docx(file_path)
        elif file_path.endswith(".txt"):
            raw_text = extract_text_from_txt(file_path)
        else:
            raise ValueError("Format non pris en charge.")

        # --- Sauvegarde du texte brut ---
        document_id = save_raw_document(file_path, raw_text)

        # --- Analyse avec LLM ---
        result = executor.invoke({
            "input": f"Analyse ce document et retourne le JSON structuré :\n{raw_text[:4000]}"
        })
        output = result["output"]

        json_data = clean_json_output(output)
        if not json_data:
            raise ValueError("JSON invalide.")

        save_analysis(document_id, json_data)

        print("\n✅ Analyse terminée et sauvegardée dans PostgreSQL !")
        print(json.dumps(json_data, indent=2, ensure_ascii=False))

    except Exception as e:
        print(f"[❌ ERREUR] Analyse échouée pour {file_path}: {e}")

# === Main ===
if __name__ == "__main__":
    base_path = r"C:\Users\NOURHENE\Desktop\app-main\ai\src\Agents\govflow\data"
    test_files = ["Resume-Nourhene-Badreddine(22).pdf", "test1.docx", "test.txt"]

    for file_name in test_files:
        file_path = os.path.join(base_path, file_name)
        analyze_document(file_path)

