# from pathlib import Path
# import json
# import os
# import re
# from dotenv import load_dotenv

# from langchain_core.tools import Tool
# from langchain_openai import ChatOpenAI
# from langchain.agents import create_agent

# from src.agents.govflow.db.db_utils import save_analysis, save_raw_document
# from src.agents.govflow.tools.docx_reader import extract_text_from_docx
# from src.agents.govflow.tools.txt_reader import extract_text_from_txt
# from src.agents.govflow.tools.pdf_chat_reader import extract_text_with_chat
# from src.agents.govflow.tools.ocr_utils import extract_text_from_pdf
# from src.agents.govflow.prompts import get_prompt


# # Charger configuration
# load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")
# OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_GOVFLOW")


# # Initialiser le modèle (LangChain v1)
# llm = ChatOpenAI(
#     model="gpt-4o-mini",
#     temperature=0,
#     api_key=OPENAI_API_KEY
# )


# # Définition des tools
# tools = [
#     extract_text_from_pdf,
#     extract_text_with_chat,
#     extract_text_from_docx,
#     extract_text_from_txt,
# ]


# # Création de l’agent
# agent = create_agent(
#     model=llm,
#     tools=tools,
#     system_prompt=get_prompt()  # chaîne de caractères
# )


# # --- UTILITAIRES JSON ---
# def clean_json_output(output: str):
#     """
#     Extrait proprement un JSON même si le modèle ajoute du texte autour.
#     """
#     try:
#         match = re.search(r"\{.*\}", output, re.DOTALL)
#         cleaned = match.group(0) if match else output
#         cleaned = cleaned.replace("```json", "").replace("```", "").strip()
#         return json.loads(cleaned)
#     except Exception as e:
#         print("Erreur parsing JSON:", e)
#         print("Texte brut reçu :\n", output)
#         return None


# # --- FONCTION PRINCIPALE ---
# def analyze_document(file_path: str):
#     print(f"\n📄 Analyse du fichier : {file_path}")

#     try:
#         # Extraction du texte
#         # if file_path.endswith(".pdf"):
#         #     raw_text = extract_text_with_chat(file_path)
#         # elif file_path.endswith(".docx"):
#         #     raw_text = extract_text_from_docx(file_path)
#         # elif file_path.endswith(".txt"):
#         #     raw_text = extract_text_from_txt(file_path)
#         # else:
#         #     raise ValueError("Format de fichier non pris en charge.")
        
        
        
        
#         if file_path.endswith(".pdf"):
#             raw_text = extract_text_with_chat.run({"path": file_path})

#         elif file_path.endswith(".docx"):
#             raw_text = extract_text_from_docx.run({"path": file_path})

#         elif file_path.endswith(".txt"):
#             raw_text = extract_text_from_txt.run({"path": file_path})

#         else:
#             raise ValueError("Format non supporté")

       


#         # Appel de l'agent — LangChain v1 utilise des messages
#         # Sauvegarde du document brut
#         document_id = save_raw_document(file_path, raw_text)

#         # Appel de l'agent — LangChain v1
#         # On passe juste une chaîne de caractères, pas un dictionnaire de messages
#         result = agent.invoke(
#             f"Analyze this document and return structured JSON:\n{raw_text}"
#         )
        
#         result = agent.invoke({
#                         "messages": [
#                             {
#                                 "role": "user",
#                                 "content": f"Analyze this document and return structured JSON:\n{raw_text[:4000]}"
#                             }
#                         ]
#                     })

#         output = result.content  # <-- ici tu prends la propriété .content


#         # result est directement une chaîne (string) dans v1
#         json_data = clean_json_output(result)  # pas result.content

#         if not json_data:
#             raise ValueError("Impossible d'analyser le JSON du modèle.")

#         # Sauvegarde en base
#         save_analysis(document_id, json_data)

#         print("\n✅ Analyse terminée et sauvegardée dans PostgreSQL !")
#         print(json.dumps(json_data, indent=2, ensure_ascii=False))

#     except Exception as e:
#         print(f"[❌ ERREUR] Analyse échouée pour {file_path} : {e}")


# # MAIN EXECUTION
# if __name__ == "__main__":
#     base_path = r"src/agents/govflow/data"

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



# src/agents/govflow/services/agent.py
import os, json, re
from pathlib import Path
from dotenv import load_dotenv

from langchain_openai import ChatOpenAI
from langchain.agents import create_agent

from ai.src.agents.govflow.tools.docx_reader import extract_text_from_docx
from ai.src.agents.govflow.tools.txt_reader import extract_text_from_txt
from ai.src.agents.govflow.tools.pdf_chat_reader import extract_text_with_chat
from ai.src.agents.govflow.tools.ocr_utils import extract_text_from_pdf
from ai.src.agents.govflow.prompts import get_prompt
from ai.src.agents.govflow.db.db_utils import save_raw_document, save_analysis

# Charger .env
load_dotenv(dotenv_path=Path(__file__).resolve().parents[4] / ".env")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY_GOVFLOW")

# LLM
llm = ChatOpenAI(model="gpt-4o-mini", temperature=0, api_key=OPENAI_API_KEY)

# Tools
tools = [
    extract_text_from_pdf,
    extract_text_from_docx,
    extract_text_from_txt
]

# Agent
agent = create_agent(
    model=llm,
    tools=tools,
    system_prompt=get_prompt()
)

# Utilitaire pour parser JSON
def clean_json_output(output: str):
    try:
        match = re.search(r"\{.*\}", output, re.DOTALL)
        cleaned = match.group(0) if match else output
        cleaned = cleaned.replace("```json", "").replace("```", "").strip()
        return json.loads(cleaned)
    except Exception as e:
        print("Erreur parsing JSON:", e)
        print("Texte brut reçu:\n", output)
        return None

# Fonction principale
def analyze_document(file_path: str):
    print(f"\n Analyse du fichier : {file_path}")
    try:
        # Extraction du texte
        if file_path.endswith(".pdf"):
            raw_text = extract_text_from_pdf.run({"path": file_path})
        elif file_path.endswith(".docx"):
            raw_text = extract_text_from_docx.run({"path": file_path})
        elif file_path.endswith(".txt"):
            raw_text = extract_text_from_txt.run({"path": file_path})
        else:
            raise ValueError("Format non supporté")

        
        document_id = save_raw_document(file_path, raw_text)

        
        ai_message = agent.invoke({
            "messages": [{
                "role": "user",
                "content": f"Analyze this document and return structured JSON:\n{raw_text[:4000]}"
            }]
        })

        # Accéder correctement à 'content' dans la réponse
        if "messages" in ai_message and len(ai_message["messages"]) > 0:
            
            ai_output = ai_message["messages"][-1].content  

            
            analysis_data = clean_json_output(ai_output)
            if not analysis_data:
                raise ValueError("Impossible de parser la réponse JSON de l'agent.")

            
            save_analysis(document_id, analysis_data)

            print("\n Analyse terminée !")
            print(json.dumps(analysis_data, indent=2, ensure_ascii=False))

        else:
            raise ValueError("Aucun message AI trouvé dans la réponse.")

    except Exception as e:
        print(f"[ ERREUR ] Analyse échouée pour {file_path} : {e}")

if __name__ == "__main__":
    base_path = r"src/agents/govflow/data"
    test_files = ["Resume-Nourhene-Badreddine(22).pdf", "test1.docx", "test.txt"]

    for file_name in test_files:
        file_path = os.path.join(base_path, file_name)
        if os.path.exists(file_path):
            analyze_document(file_path)
        else:
            print(f"[Fichier introuvable] {file_path}")

# # MAIN
# if __name__ == "__main__":
#     base_path = r"src/agents/govflow/data"
#     test_files = ["Resume-Nourhene-Badreddine(22).pdf", "test1.docx", "test.txt"]

#     for file_name in test_files:
#         file_path = os.path.join(base_path, file_name)
#         if os.path.exists(file_path):
#             analyze_document(file_path)
#         else:
#             print(f"[Fichier introuvable] {file_path}")
