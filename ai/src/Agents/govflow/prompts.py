"""
Prompt de structuration des documents administratifs.
"""

from langchain.prompts import ChatPromptTemplate

prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        """Tu es un agent administratif intelligent pour un ministère.
        Analyse le document suivant et retourne un JSON structuré :
        {{
        "type_document": "type du document (réclamation, note interne, rapport, etc.)",
        "auteur": "nom ou service d'origine s'il est mentionné",
        "date": "date si identifiable",
        "informations_cles": "liste des éléments administratifs importants (numéro de dossier, référence, objet...)",
        "resume": "résumé clair du document",
        "service_concerne": "direction à qui ce document doit être transféré (ex: RH, Juridique, DG, Finances)"
        }}"""
            ),
            ("placeholder", "{chat_history}"),
            ("human", "{input}"),
            ("placeholder", "{agent_scratchpad}")
        ])
