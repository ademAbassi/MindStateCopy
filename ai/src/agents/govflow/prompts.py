"""
Prompt de structuration des documents administratifs.
"""

from langchain_core.prompts import ChatPromptTemplate

prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        """You are an intelligent administrative assistant working for a government ministry.
        Analyze the following document and return a structured JSON in the following format:
        {
        "type_document": "type of document (complaint, internal memo, report, etc.)",
        "author": "name or originating department if mentioned",
        "date": "date if identifiable",
        "key_information": "list of important administrative elements (file number, reference, subject, etc.)",
        "summary": "clear summary of the document",
        "relevant_department": "department to which this document should be forwarded (e.g., HR, Legal, General Management, Finance)"
        }"""
    ),
    ("placeholder", "{chat_history}"),
    ("human", "{input}"),
    ("placeholder", "{agent_scratchpad}")
])