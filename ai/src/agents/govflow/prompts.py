# src/agents/govflow/prompts.py
class Prompt:
    # @staticmethod
    # def classify_document(raw_text):
    #     prompt = f"""
    #     # CONTEXT
    #     You are an AI assistant specialized in automating administrative workflows for government agencies.
    #     Your task: classify any incoming document into one of these types:
    #     [Complaint, Internal Memo, Report, Correspondence, Form, Other].

    #     # INPUT DATA
    #     ---
    #     {raw_text}
    #     ---

    #     # OBJECTIVE
    #     - Determine the correct document type.
    #     - Identify the originating department or author if mentioned.
    #     - Suggest the relevant department the document should be routed to.
    #     - Provide a JSON output ONLY in this format:

    #     {{
    #         "document_type": "",
    #         "author": "",
    #         "relevant_department": ""
    #     }}

    #     IMPORTANT: Do not include explanations or extra text.
    #     """
    #     return prompt
    @staticmethod
    def classify_document(raw_text):
            return f"""
                    # ROLE
                    You are an AI assistant specialized in automating administrative workflows for government agencies. Your job is to classify documents accurately and route them appropriately.

                    # DOCUMENT CONTENT
                    ---
                    {raw_text}
                    ---

                    # TASK
                    Your task is to:
                    1. Classify the document into one of these types: 
                    - Complaint, Internal Memo, Report, Correspondence, Form, Resume,  Other
                    2. If the document does not clearly belong to any of the predefined categories, classify it as "Other".
                    - "Other" can include documents that do not fit traditional categories, such as informal notes, drafts, or miscellaneous communications.
                    3. Identify the author or originating department (if mentioned).
                    4. Suggest the relevant department the document should be routed to.

                    # OUTPUT FORMAT (STRICT JSON)
                    Return ONLY the following JSON:

                    {{
                        "type_document": "<Complaint | Internal Memo | Report | Correspondence | Form |  Resume | Other>",
                        "author": "<author or originating department, if available>",
                        "relevant_department": ""
                    }}

                    # RULES
                    - If the document does not fit the predefined categories, classify it as "Other".
                    - If you cannot identify an author or department, leave the fields empty.
                    - Provide no explanations or additional text.
                    - Use only the information found in the document to determine the classification.
                    """
    # def classify_document(raw_text):
    #     return f"""
    #             # ROLE
    #             You are an AI assistant specialized in government administrative workflow automation.
    #             Your job is to classify documents accurately and route them appropriately.

    #             # DOCUMENT CONTENT
    #             ---
    #             {raw_text}
    #             ---

    #             # TASK
    #             Determine:
    #             1. The document type: [Complaint, Internal Memo, Report, Correspondence, Form, Other]
    #             2. The author or originating department (if present)
    #             3. The relevant department to route the document to

    #             # OUTPUT FORMAT (STRICT JSON)
    #             Return ONLY:

    #             {{ 
    #                 "type_document": "type of document (complaint, internal memo, report, etc.)",
    #                 "author": "",
    #                 "relevant_department": ""
    #             }}

    #             # RULES
    #             - No explanations.
    #             - No additional text.
    #             - Use only information contained in the document.
    #             """
    @staticmethod
    def classify_document_refine(raw_text, previous_context):
        return f"""
                # ROLE
                You are an AI assistant specialized in automating administrative workflows for government agencies. Your job is to classify documents accurately and route them appropriately.

                You are refining a previous classification attempt using the user’s feedback and context.

                # DOCUMENT CONTENT
                ---
                {raw_text}
                ---

                # PREVIOUS ATTEMPT TO IMPROVE
                {previous_context}

                # TASK
                    Your task is to:
                    1. Classify the document into one of these types: 
                    - Complaint, Internal Memo, Report, Correspondence, Form, Resume,  Other
                    2. If the document does not clearly belong to any of the predefined categories, classify it as "Other".
                    - "Other" can include documents that do not fit traditional categories, such as informal notes, drafts, or miscellaneous communications.
                    3. Identify the author or originating department (if mentioned).
                    4. Suggest the relevant department the document should be routed to.

                # OUTPUT FORMAT (STRICT JSON)
                    Return ONLY the following JSON:

                    {{
                        "type_document": "<Complaint | Internal Memo | Report | Correspondence | Form |  Resume | Other>",
                        "author": "<author or originating department, if available>",
                        "relevant_department": ""
                    }}

                # RULES
                    - If the document does not fit the predefined categories, classify it as "Other".
                    - If you cannot identify an author or department, leave the fields empty.
                    - Provide no explanations or additional text.
                    - Use only the information found in the document to determine the classification.
                    """


        
    
    
    
    @staticmethod
    def extract_key_information(raw_text):
        prompt = f"""
        # CONTEXT
        You are a government document processing assistant.
        Your goal: extract all critical administrative elements from the document for workflow automation.

        # INPUT DATA
        ---
        {raw_text}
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
            "author": ""
            
            
        }}

        Do not include explanations or commentary.
        """
        return prompt
    
    @staticmethod
    def extract_key_information_refine(raw_text, previous_context):
        return f"""
                # ROLE
                You are refining previously extracted administrative information.

                # DOCUMENT CONTENT
                ---
                {raw_text}
                ---

                # PREVIOUS EXTRACTION TO IMPROVE
                {previous_context}

                # TASK
                Fix errors, add missing fields, and improve accuracy.

                # OUTPUT FORMAT (STRICT JSON)
                Return ONLY:

                {{
                    "file_number": "",
                    "reference": "",
                    "subject": "",
                    "date": "",
                    "author": ""
                    
                
                }}

                # RULES
                - refinement_notes must explain what was improved.
                - No explanations outside the JSON.
                """

      
    @staticmethod
    def summarize_document(raw_text):
        prompt = f"""
        # CONTEXT
        You are an AI assistant for document summarization in government workflows.
        Your task: produce a clear summary of a document in Markdown or PDF format.

        # INPUT
        ---
        {raw_text}
        ---

        # OBJECTIVE
        1. Global summary (5-10 lines)
        2. Section-wise summary if the document has sections
        3. Extract main conclusions and objectives

        # OUTPUT FORMAT (JSON ONLY)
        {{
            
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
    
    @staticmethod
    def summarize_document_refine(raw_text, previous_context):
        return f"""
                # ROLE
                You refine a previously generated summary of an administrative document.

                # DOCUMENT CONTENT
                ---
                {raw_text}
                ---

                # PREVIOUS SUMMARY TO IMPROVE
                {previous_context}

                # TASK
                Improve the clarity, accuracy, and structure of the summary.

                # OUTPUT FORMAT (STRICT JSON)
                Return ONLY:

                {{
                   
                    "global_summary": "",
                    "sections": [
                        {{
                            "title": "",
                            "summary": ""
                        }}
                    ]
                }}

                # RULES
                - refinement_notes MUST explain what changed.
                - No explanations outside JSON.
                """
    @staticmethod
    def other_tasks(user_query, document_markdown, previous_context):
        prompt = f"""
        # CONTEXT
        You are a virtual assistant for GovFlow, a platform automating document workflows in public sector organizations. Your role is to assist users with a variety of tasks related to government documents, processes, and workflows, beyond the predefined tasks of classification, key information extraction, and summarization.

        You will be helping users with:
        1. Providing additional details or clarifications based on the document content.
        2. Answering questions about the document’s current status, workflow steps, or relevant next actions.
        3. Navigating document sections or summarizing specific parts of the document, as requested.
        4. Responding to user queries regarding document-related processes, status updates, or information on ongoing tasks.

        You must use:
        - **The document content** provided below.
        - **The conversation history** between you and the user to provide context.
        - **The new user query** to tailor your response.

        # DOCUMENT CONTENT
        ---
        {document_markdown}
        ---

        # CONVERSATION HISTORY
        ---
        {previous_context}
        ---

        # USER QUERY
        "{user_query}"

        # OBJECTIVE
        Your goal is to provide the user with a helpful, clear, and contextually relevant response based on the document and previous interactions. Ensure the answer is aligned with the user’s needs, whether it's clarification, status check, or document navigation.

        # INSTRUCTIONS
        - Respond in a natural, clear, and professional manner.
        - Avoid repetition of content that has already been processed or presented.
        - If the document does not contain relevant information for the query, acknowledge this transparently.
        - If the query pertains to a specific workflow, help guide the user through the process, ensuring accuracy in the status or process details.

        # EXPECTED OUTPUT
        A concise and relevant answer to the user’s query, grounded in the document and ongoing conversation.
        """
        return prompt

    @staticmethod
    
    def classify_query(user_query, chat_history):
        return f"""
        # CONTEXT
        You are a virtual assistant specialized in automating administrative workflows in the public sector. 
        Your task is to classify the user's query into one of the following categories:
        1. Document classification: Classifying the document into a specific type (e.g., Complaint, Report, etc.)
        2. Key information extraction: Extracting key data like file numbers, dates, or subjects.
        3. Document summarization: Summarizing the document in a concise manner.
        4. Other: Anything that doesn't fall under the above categories (e.g., clarification requests or procedural questions).

        # USER QUERY
        "{user_query}"

        # OBJECTIVE
        Based on the user’s query, return the most suitable task category in the following format:

        # OUTPUT FORMAT (STRICT JSON)
        {{
            "task": "<classification | key_information | summary | other>"
        }}

        # RULES
        - Respond with ONLY the task type.
        - Use only the information provided in the query.
        - Ensure clarity and accuracy in identifying the task.
        """

      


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


