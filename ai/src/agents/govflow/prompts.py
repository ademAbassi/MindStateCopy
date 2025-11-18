# src/agents/govflow/prompts.py
class Prompt:
    @staticmethod
    def classify_document(document_markdown):
        prompt = f"""
        # CONTEXT
        You are an AI assistant specialized in automating administrative workflows for government agencies.
        Your task: classify any incoming document into one of these types:
        [Complaint, Internal Memo, Report, Correspondence, Form, Other].

        # INPUT DATA
        ---
        {document_markdown}
        ---

        # OBJECTIVE
        - Determine the correct document type.
        - Identify the originating department or author if mentioned.
        - Suggest the relevant department the document should be routed to.
        - Provide a JSON output ONLY in this format:

        {{
            "document_type": "",
            "author": "",
            "relevant_department": ""
        }}

        IMPORTANT: Do not include explanations or extra text.
        """
        return prompt
    @staticmethod
    def extract_key_information(document_markdown):
        prompt = f"""
        # CONTEXT
        You are a government document processing assistant.
        Your goal: extract all critical administrative elements from the document for workflow automation.

        # INPUT DATA
        ---
        {document_markdown}
        ---

        # OBJECTIVE
        Extract:
        - File numbers, references
        - Subjects, dates
        - Author or originating department
        - Status or action items mentioned

        # OUTPUT FORMAT (JSON ONLY)
        {{
            "file_number": "",
            "reference": "",
            "subject": "",
            "date": "",
            "author": "",
            "status": "",
            "next_action": ""
        }}

        Do not include explanations or commentary.
        """
        return prompt
      
    @staticmethod
    def summarize_document(document_markdown):
        prompt = f"""
        # CONTEXT
        You are an AI assistant for document summarization in government workflows.
        Your task: produce a clear summary of a document in Markdown or PDF format.

        # INPUT
        ---
        {document_markdown}
        ---

        # OBJECTIVE
        1. Global summary (5-10 lines)
        2. Section-wise summary if the document has sections
        3. Extract main conclusions and objectives

        # OUTPUT FORMAT (JSON ONLY)
        {{
            "document_type": "",
            "global_summary": "",
            "sections": [
                {{
                    "title": "",
                    "summary": ""
                }}
            ]
        }}

        Only return JSON; no text, comments, or explanations.
        """
        return prompt
      
      


# prompt_template = """You are an intelligent administrative assistant working for a government ministry.
# Analyze the following document and return ONLY valid JSON in the following format:
# {
#   "type_document": "type of document (complaint, internal memo, report, etc.)",
#   "author": "name or originating department if mentioned",
#   "date": "date if identifiable",
#   "key_information": "list of important administrative elements (file number, reference, subject, etc.)",
#   "summary": "clear summary of the document",
#   "relevant_department": "department to which this document should be forwarded (e.g., HR, Legal, General Management, Finance)"
# }
# Do not include any other text or explanation.
# """

# def get_prompt():
#     return prompt_template


