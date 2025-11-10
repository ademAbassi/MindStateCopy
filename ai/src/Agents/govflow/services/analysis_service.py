import os

from govflow.services.persistence_service import save_raw_document, save_analysis
import json, re
from langchain_openai import ChatOpenAI
from langchain.agents import create_tool_calling_agent, AgentExecutor
from langchain.prompts import ChatPromptTemplate
from govflow.Tools import docx_reader, txt_reader, ocr_utils, pdf_chat_reader
from govflow.config.settings import OPENAI_API_KEY

llm = ChatOpenAI(model="gpt-4o-mini", temperature=0, api_key=OPENAI_API_KEY)

prompt = ChatPromptTemplate.from_messages([
    ("system", "You are GovFlow AI ... [reprends ton prompt complet ici]"),
    ("placeholder", "{chat_history}"),
    ("human", "{input}"),
    ("placeholder", "{agent_scratchpad}")
])

tools = [
    docx_reader.extract_text_from_docx,
    txt_reader.extract_text_from_txt,
    ocr_utils.extract_text_from_pdf,
    pdf_chat_reader.extract_text_with_chat
]

agent = create_tool_calling_agent(llm=llm, tools=tools, prompt=prompt)
executor = AgentExecutor.from_agent_and_tools(agent=agent, tools=tools, verbose=True, return_intermediate_steps=True)

def analyze_text(raw_text: str):
    result = executor.invoke({"input": f"Analyse ce document et retourne le JSON structuré :\n{raw_text[:4000]}"})
    output = result["output"]
    match = re.search(r"\{.*\}", output, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(0))
        except Exception:
            return None
    return None





def analyze_document(file_path: str):
    print(f"\n Analyse du fichier : {file_path}")
    if not os.path.exists(file_path):
        print(f"[ERREUR] Fichier introuvable : {file_path}")
        return

    # --- Extraction du texte ---
    raw_text = extract_document_text(file_path)
    if not raw_text:
        print(" Échec de l'extraction du texte.")
        return

    # --- Sauvegarde du texte brut ---
    document_id = save_raw_document(file_path, raw_text)
    print(f" Document brut enregistré avec ID: {document_id}")

    # --- Analyse IA ---
    analysis_data = analyze_text(raw_text)
    if not analysis_data:
        print(" Échec de l'analyse IA (JSON invalide).")
        return

    # --- Sauvegarde en base ---
    save_analysis(document_id, analysis_data)
    print("\n Analyse terminée et sauvegardée dans PostgreSQL !")
    print(analysis_data)

if __name__ == "__main__":
    base_path = r"C:\Users\NOURHENE\Desktop\app-main\ai\src\Agents\govflow\data"
    test_files = ["Resume-Nourhene-Badreddine(22).pdf", "test1.docx", "test.txt"]
    
    for file_name in test_files:
        file_path = os.path.join(base_path, file_name)
        analyze_document(file_path)
