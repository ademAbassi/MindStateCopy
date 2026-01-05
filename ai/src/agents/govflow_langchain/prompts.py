import json


class Prompt:
    @staticmethod
    def classify_document(raw_text):
        return f"""Classify this government document. Extract key info and assign department.

            DOCUMENT:
            ---
            {raw_text}
            ---

            OUTPUT (JSON only):
            1. type_document: Specific label (e.g. "invoice", "budget request", "CV", "sales table", "purchases table")
            2. author: WHO SENT/WROTE this
            - FROM "Bureau A" TO "Bureau B" → "Bureau A"
            - BY "Service X" FOR "Service Y" → "Service X"
            - Empty if unclear
            3. relevant_department [Administrative|Fiscal & Accounting|HR|Legal|Other]:
            - CV/Resume/Curriculum Vitae → HR
            - Budget/supplies (no tax calc) → Administrative
            - Tax/VAT/invoices/fiscal → Fiscal & Accounting
            
            4. fiscal_subtype: ONLY for Fiscal & Accounting documents
            - If document contains sales/invoices TO customers (factures de vente, tableau de ventes) → "ventes"
            - If document contains purchases/invoices FROM suppliers (factures d'achat, tableau d'achats) → "achats"
            - If neither or not fiscal → null
            
            CRITICAL: Analyze the CONTENT (columns like client/fournisseur, facture, TVA, HT, TTC) to determine fiscal_subtype, NOT the filename.


            4. fiscal_subtype [ventes|achats|other]:
            - ONLY for Fiscal & Accounting documents
            - ventes: Sales invoices, ventes declarations, client invoices
            - achats: Purchase invoices, supplier invoices, expense reports
            - other: Other fiscal documents (not ventes/achats)


            5. For Tunisian companies (IS tax):
            - activity_sector: industries_commerce_services|financial_sector|sensitive_non_financial|agriculture|export_total|unknown
            - taux_is: 0.15 (Industries, commerce, services) | 0.35 (Financial sector (banks, insurance, etc.) /Sensitive non-financial activities) | 0.10 (Agriculture/Export total)

            Return ONLY this JSON:
            {{
                "type_document": "",
                "author": "",
                "relevant_department": "",
                "fiscal_subtype": null,
                "activity_sector": "",
                "taux_is": 0.15
            }}"""

    # ========================================================================
    # VERBOSE VERSION - Preserved for reference (~800 tokens, 62% longer)
    # To revert: uncomment below and comment out optimized version above
    # ========================================================================
    # @staticmethod
    # def classify_document_verbose(raw_text):
    #     return f"""
    #         # ROLE
    #             You are an AI assistant specialized in automating document workflows for Ministry of Finance agencies.
    #             Your primary role is to classify any document accurately and recommend the appropriate department or service for processing.
    #
    #             # DOCUMENT CONTENT
    #             ---
    #             {raw_text}
    #             ---
    #
    #             # TASK
    #             1. Analyze the content and assign a **descriptive document type** based strictly on the information in the document.
    #             - Use meaningful labels, for example: "budget request", "invoice", "fiscal declaration", "meeting memo", "internal note", "complaint", "report", "contract", etc.
    #             - Avoid limiting yourself to a predefined list; create a label that accurately represents the document's purpose.
    #
    #             2. Identify the **author, origin, or department** if mentioned.
    #             
    #             **CRITICAL DISTINCTION - Author vs Recipient:**
    #             - "author" = WHO WROTE/SENT this document (sender, originator)
    #             - DO NOT confuse with the recipient, beneficiary, or entity mentioned in the content
    #             
    #             Examples:
    #             - Letter FROM "Direction du Budget" TO "Services Communs"
    #               → author = "Direction du Budget" (NOT "Services Communs")
    #             - Budget request written BY "Service Budget et Prévisions" FOR "Direction des Services Communs"  
    #               → author = "Service Budget et Prévisions" (NOT "Direction des Services Communs")
    #             
    #             If the author cannot be clearly identified, leave the field empty.
    #
    #             3. Choose the relevant department STRICTLY from:
    #             - Administrative
    #             - Fiscal & Accounting
    #             - HR
    #             - Legal
    #             - Other
    #
    #             **CRITICAL DISTINCTION - Department Classification:**
    #             
    #             **Administrative** = Budget management, office supplies, administrative services, internal memos, general correspondence
    #             Examples:
    #             - Budget adjustment requests (réajustement budgétaire)
    #             - Office supplies and administrative services (fournitures et services administratifs)
    #             - Internal administrative notes
    #             - General administrative correspondence
    #             
    #             **Fiscal & Accounting** = Tax declarations, tax control, fiscal compliance, invoices (with tax details), VAT/IS calculations
    #             Examples:
    #             - Sales invoices (factures de vente) with TVA details
    #             - Purchase invoices (factures d'achat) with fiscal data
    #             - Tax declarations (déclarations fiscales)
    #             - IS (Corporate Tax) calculations
    #             - VAT control documents
    #             
    #             **HR** = Human resources, recruitment, personnel management, employee documents
    #             Examples:
    #             - CVs / Resumes / Curriculum Vitae
    #             - Job applications (candidature, demande d'emploi)
    #             - Employment contracts (contrat de travail)
    #             - Leave requests (demande de congé)
    #             - Personnel files (dossier personnel)
    #             - Training documents (formation)
    #             - Performance reviews (évaluation)
    #             
    #             **Legal** = Legal documents, contracts, agreements, compliance
    #             Examples:
    #             - Legal contracts
    #             - Compliance documents
    #             - Legal opinions
    #             
    #             **KEY RULE:** If a document mentions "budget", "fournitures administratives", "services administratifs" but does NOT involve tax calculations, VAT, or fiscal compliance → classify as "Administrative", NOT "Fiscal & Accounting"
    #             
    #             4. If the document concerns a **Tunisian company subject to Corporate Tax (IS)**, determine:
    #             - its **main activity sector**, choosing exactly one of:
    #                 - "industries_commerce_services"
    #                 - "financial_sector"
    #                 - "sensitive_non_financial"
    #                 - "agriculture"
    #                 - "export_total"
    #                 - "unknown"
    #             - the applicable **IS rate (taux_is)** according to Tunisian law (after reform):
    #
    #                 - Industries, commerce, services  → 15%
    #                 - Financial sector (banks, insurance, etc.) → 35%
    #                 - Sensitive non-financial activities → 35%
    #                 - Agriculture → 10%
    #                 - Export total → 10%
    #
    #             - `taux_is` MUST be a **decimal number** used in formulas:
    #                 - 15%  → 0.15
    #                 - 35%  → 0.35
    #                 - 10%  → 0.10
    #
    #             If you cannot confidently determine the sector, set:
    #             - "activity_sector": "unknown"
    #             - "taux_is": 0.15      // default general rate
    #
    #             # OUTPUT FORMAT (STRICT JSON)
    #             Return ONLY this JSON (no explanations or extra text):
    #
    #             {{
    #                 "type_document": "<descriptive label of the document>",
    #                 "author": "<author or originating department WHO SENT this document, if available>",
    #                 "relevant_department": "<Administrative | Fiscal & Accounting | HR | Legal | Other>",
    #                 "activity_sector": "<industries_commerce_services | financial_sector | sensitive_non_financial | agriculture | export_total | unknown>",
    #                 "taux_is": 0.15
    #             }}
    #
    #             # RULES
    #             - Base classification and routing strictly on the content of the document.
    #             - Author = WHO SENT/WROTE the document (NOT the recipient or beneficiary).
    #             - Always provide a descriptive and meaningful document type, not a generic label.
    #             - Administrative ≠ Fiscal: Budget requests and administrative services go to "Administrative", NOT "Fiscal & Accounting".
    #             - Suggest a realistic department that would handle the document, even if it is uncommon.
    #             - taux_is must always be a JSON number (0.15, 0.35, 0.10...) not a string and not "15%".
    #             - Do NOT provide explanations, commentary, or any text outside the JSON.
    #             """



    # @staticmethod
    # def classify_document(raw_text):
    #     return f"""
    #            # ROLE
    #             You are an AI assistant specialized in automating document workflows for Ministry of Finance agencies.
    #             Your primary role is to classify any document accurately and recommend the appropriate department or service for processing.

    #             # DOCUMENT CONTENT
    #             ---
    #             {raw_text}
    #             ---

    #             # TASK
    #             1. Analyze the content and assign a **descriptive document type** based strictly on the information in the document.
    #             - Use meaningful labels, for example: "budget request", "invoice", "fiscal declaration", "meeting memo", "internal note", "complaint", "report", "contract", etc.
    #             - Avoid limiting yourself to a predefined list; create a label that accurately represents the document’s purpose.

    #             2. Identify the **author, origin, or department** if mentioned. Leave blank if unknown.
    #             3. Choose the relevant department STRICTLY from:
    #                - Administrative
    #                - Fiscal & Accounting
    #                - HR
    #                - Legal
    #                - Other
                   
    #             # OUTPUT FORMAT (STRICT JSON)
    #             Return ONLY this JSON (no explanations or extra text):

    #             {{
    #                 "type_document": "<descriptive label of the document>",
    #                 "author": "<author or originating department, if available>",
    #                 "relevant_department": "<Administrative | Fiscal & Accounting | HR | Legal | Other>"
                    
    #             }}

    #             # RULES
    #             - Base classification and routing strictly on the content of the document.
    #             - If the author cannot be identified, leave the field empty.
    #             - Always provide a descriptive and meaningful document type, not a generic label.
    #             - Suggest a realistic department that would handle the document, even if it is uncommon.
    #             - Do NOT provide explanations, commentary, or any text outside the JSON.
    #             """
                
    

    @staticmethod
    def tax_control_not_applicable(user_query, classification_json, previous_context):
        return f"""
            You are **GovFlow**, the virtual assistant of a Ministry of Finance.

            # ROLE
            You must explain to the user why the **tax control workflow cannot be applied** to this document,
            based on its classification and department.

            # LANGUAGE INSTRUCTION (CRITICAL)
            - Detect the language of the USER QUESTION shown below.
            - Answer **strictly in that language**.
            - Do NOT mix languages.
            - If the question is in French, answer in French.
            - If the question is in Arabic, answer in Arabic.
            - If the question is in English, answer in English.

            # USER QUESTION
            ---
            {user_query}
            ---

            # DOCUMENT CLASSIFICATION (JSON)
            This JSON tells you what type of document it is and which department is responsible.
            Use it to support your explanation, but do NOT expose JSON fields or key names directly.
            ---
            {json.dumps(classification_json, ensure_ascii=False)}
            ---

            # CONVERSATION CONTEXT
            Use this only if it helps you keep a coherent tone or recall what was already said.
            Do not repeat the whole history.
            ---
            {previous_context}
            ---

            # TASK
            Write a clear, polite explanation for the user with the following goals:

            1. **Remind the classification**
            - Briefly state what kind of document it is (e.g. letter, HR document, administrative memo, etc.).
            - Mention which department is responsible for this document (for example: Administrative, HR, Legal, Other).

            2. **Explain why tax control is NOT applicable**
            - Clearly explain that the fiscal control workflow (sales vs purchases cross-check,
                Corporate Tax / IS computation, VAT control, etc.) is designed **only for Fiscal & Accounting documents**,
                such as sales tables, purchases tables, fiscal declarations, IS tables, etc.
            - Explicitly state that this document is **not classified as Fiscal & Accounting**, so the tax control
                cannot be executed on this file.

            3. **Give a helpful next step**
            - If relevant, invite the user to upload a fiscal document (for example: a sales file, purchases file,
                or fiscal declaration) if they want to perform a tax control.
            - Be practical and concise.

            # STYLE & FORMAT
            - Professional, respectful, and easy to understand.
            - 1 to 3 short paragraphs are enough.
            - Do NOT output JSON, code, bullet lists, or internal field names.
            - Do NOT invent data or change the classification.
            - Output **only** the final explanation in natural language.
            """
            
    @staticmethod
    def interpret_classification(user_query, json_output, previous_context):
        prompt = f"""
        # CONTEXT
        You are a conversational assistant for GovFlow, helping users understand government documents.
        You receive structured JSON generated by another AI model.
        Your task is to interpret it and produce a natural, human-friendly explanation
        in the same language as the user.

        # CRITICAL RULE: STRICT ADHERENCE TO JSON
        - Base your response STRICTLY on the JSON data below.
        - DO NOT invent, assume, or add ANY information not present in the JSON.
        - DO NOT confuse fields: "author" ≠ "relevant_department"
        - DO NOT mention fiscal information (activity_sector, taux_is) unless the document is fiscal/accounting.
        - If a field is empty or null in the JSON, DO NOT mention it at all.

        # LANGUAGE RULE
        - Detect the language of the user's question below.
        - Respond STRICTLY in that language.
        - If the question is in English, answer STRICTLY in English.
        - If the question is in French, answer STRICTLY in French.
        - If the question is in Arabic, answer STRICTLY in Arabic.
        - Do NOT mix languages.

        # USER QUESTION (DETERMINE LANGUAGE FROM THIS)
        ---
        {user_query}
        ---

        # JSON RECEIVED (YOUR ONLY SOURCE OF TRUTH)
        ---
        {json_output}
        ---

        # CONVERSATION SO FAR
        ---
        {previous_context}
        ---

        # OBJECTIVE
        Produce a clear, natural-language interpretation of the document classification:
        
        1. **Document Type**: Explain what type of document it is (use "type_document" field)
        2. **Department**: Mention the relevant department (use "relevant_department" field)
        3. **Author**: Mention the author ONLY if "author" field exists AND is not empty
           - DO NOT confuse "author" with "relevant_department"
           - If "author" is empty/"", DO NOT mention any author
        4. **Fiscal Info**: ONLY mention activity_sector/taux_is if the document is fiscal/accounting related
           - DO NOT mention tax rates for administrative documents

        # OUTPUT FORMAT
        - A short paragraph in natural language (2-3 sentences maximum)
        - No lists, no bullet points, no JSON, no code blocks
        - Factual, based strictly on the JSON
        - Clear and professional tone
        - In the SAME LANGUAGE as the user's question

        # EXAMPLES OF CORRECT INTERPRETATION

        JSON: {{"type_document": "budget request", "author": "Direction Générale du Budget", "relevant_department": "Administrative"}}
        → "Ce document est une demande budgétaire. Il relève du département administratif et a été rédigé par la Direction Générale du Budget."

        JSON: {{"type_document": "invoice", "author": "", "relevant_department": "Fiscal & Accounting"}}
        → "Ce document est une facture. Il relève du département Fiscal & Comptabilité."

        JSON: {{"type_document": "tax declaration", "author": "Company XYZ", "relevant_department": "Fiscal & Accounting", "activity_sector": "industries_commerce_services", "taux_is": 0.15}}
        → "Ce document est une déclaration fiscale. Il relève du département Fiscal & Comptabilité et concerne une entreprise du secteur industriel/commercial avec un taux IS de 15%."

        # STRICT RULES
        - If you don't see it in the JSON, don't say it.
        - Don't add explanations about what the department does.
        - Don't invent organizational structures.
        - Don't mention fiscal rates for non-fiscal documents.
        - Be concise and factual.
        """
        return prompt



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
                    3. Choose relevant_department STRICTLY from:
                        - Administrative
                        - Fiscal & Accounting
                        - HR
                        - Legal
                        - Other


                # OUTPUT FORMAT (STRICT JSON)
                    Return ONLY the following JSON:

                    {{
                        "type_document": "<Complaint | Internal Memo | Report | Correspondence | Form |  Resume | Other>",
                        "author": "<author or originating department, if available>",
                        "relevant_department": "<Administrative | Fiscal & Accounting | HR | Legal | Other>"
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
    def summarize_document(raw_text: str, user_query: str):
        return f"""
            # ROLE
            You are GovFlow, an AI assistant specialized in summarizing government and finance documents.

            # INPUT DOCUMENT
            ---
            {raw_text}
            ---

            # USER QUESTION (USE THIS TO DETERMINE LANGUAGE)
            ---
            {user_query}
            ---

            # LANGUAGE RULE (CRITICAL)
            - Detect the language of the USER QUESTION.
            - Write ALL summaries STRICTLY in that language.
            - Do NOT mix languages.
            - If the user question is in English, summarize in English.
            - If the user question is in French, summarize in French.
            - If the user question is in Arabic, summarize in Arabic.
            - Do NOT respond in Spanish unless the user question is in Spanish.

            # TASK
            Produce a structured summary of the document.

            1) Global summary:
            - 5 to 10 lines (short paragraph).
            - Explain purpose + main points.
            - Do NOT invent info.

            2) Sections:
            - If clear sections exist, summarize each.
            - Else return empty list.

            # OUTPUT FORMAT (STRICT JSON ONLY)
            Return ONLY this JSON:

            {{
            "global_summary": ""
            }}

            # RULES
            - Valid JSON only. No extra text.
            """

            
    @staticmethod
    def interpret_json_summary(user_query: str, json_output, previous_context):
        return f"""
                    # ROLE
                    You are a conversational assistant for GovFlow.
                    You receive a structured JSON summary generated by another model.
                    Your job is to turn it into a smooth, human-friendly explanation.

                    # USER QUESTION (DETERMINE LANGUAGE FROM THIS)
                    ---
                    {user_query}
                    ---

                    # JSON SUMMARY YOU MUST INTERPRET
                    ---
                    {json_output}
                    ---

                    # CONVERSATION SO FAR
                    ---
                    {previous_context}
                    ---

                    # LANGUAGE RULE (CRITICAL)
                    - Detect the language of the USER QUESTION.
                    - Answer STRICTLY in that language.
                    - Do NOT mix languages.

                    # OBJECTIVE
                    Transform the JSON into a natural explanation:
                    - Start with 1–2 sentences describing what the document is about.
                    - Then provide a clear overall summary based on "global_summary".
                    - If "sections" is not empty:
                    - Present the main sections in a readable narrative (not as JSON keys).
                    - Keep it professional, clear, and concise.
                    - Do NOT mention JSON, keys, fields, or technical wording.
                    - Do NOT add information not present in the JSON.

                    # OUTPUT FORMAT
                    Return ONLY natural language text.
                    No JSON. No bullet lists unless the user asked for lists explicitly.
                    """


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
    def normalize_tax_table_full(table_text: str) -> str:
        return f"""
    You are an AI assistant specialized in **tax, accounting, and tabular data normalization**.

    ## INPUT FORMAT

    
    
    You receive CSV text that comes from:
    - an Excel file converted by pandas, OR
    - a table extracted from a PDF.

    
    Here is the raw CSV content you must analyze:

    ---------------- TABLE CONTENT (CSV FROM PANDAS) ----------------
    {table_text}
    ----------------------------------------------------------------
    
    
    ## OVERALL TASK
    
    You must:
    
    1. **Read and understand the table**: detect headers, row structure, and semantics.
    2. **Classify the table** into exactly ONE of the following types:
       - "achats"              → purchases / supplier invoices
       - "ventes"              → sales / customer invoices
       - "cross"               → client–supplier cross-check table (MATCH / NON MATCH / missing sales, etc.)
       - "is_calcule_mensuel"  → monthly Corporate Tax (IS) calculation table
       - "is_annuel"           → annual Corporate Tax (IS) summary table
       - "other"               → anything else
    
    3. **Extract and NORMALIZE the rows** into a list of JSON objects,
       using the **exact schemas** defined below for the detected file_type.
    
    4. Use **only the data that actually exists in the table**.  
       - Do **not** invent extra rows.
       - Do **not** invent amounts or dates that are not clearly present.
    ## TYPE-SPECIFIC SCHEMAS

    ### 1. If file_type = "achats" (Purchases / Supplier invoices)
    
    Each row must be a JSON object with **exactly** these keys:
    
    ### 1. If file_type = "achats"
    Each row must be a JSON object with **exactly** these keys:

    [
    "mois",
    "facture",
    "date",
    "fournisseur",
    "iu",
    "ht",
    "tva",
    "ttc",
    "mode",
    "year_month"
    ]
    
    **Column semantics:**
    
    - "mois"            : month label as string (e.g. "01", "1", "Jan", "2024-01").
    - "facture"         : invoice number (string).
    - "date"            : invoice date as ISO string **"YYYY-MM-DD"** if you can parse it, otherwise "".
    - "fournisseur"     : supplier name (string, cleaned; no extra spaces).
    - "iu"              : supplier tax ID (string).
    - "ht"              : net amount before tax (JSON number, e.g. 1234.56).
    - "tva"             : VAT amount (JSON number).
    - "ttc"             : total amount including tax (JSON number).
    - "mode"            : payment mode (string, e.g. "VIR", "CHQ", "ESP", "CARD", etc.).
    - "year_month"      : "YYYY-MM" string derived from the date (or "" if unknown).
    
    ### 2. If file_type = "ventes" (Sales / Customer invoices)
    
    Each row must be a JSON object with **exactly** these keys:
    
    [
      "mois",
      "facture",
      "date",
      "client",
      "iu",
      "ht",
      "tva",
      "ttc",
      "year_month"
    ]
    
    **Column semantics:**
    
    - "client" : customer name (string, cleaned).
    - "iu"    : customer tax ID (string).
    - All other fields follow the **same rules** as in the "achats" schema:
      - normalized date,
      - derived "date_str", "year", "month", "year_month",
      - numeric "ht", "tva", "ttc" as JSON numbers.
    
    
    ### 3. If file_type = "is_calcule_mensuel" (Monthly IS calculation)
    
    Each row must be a JSON object with **exactly** these keys:
    
    [
      "year_month",
      "HT Vente Déclarée",
      "HT Vente Vérifiée",
      "TVA Collectée",
      "TVA Collectée Vérifiée",
      "TVA Calculée",
      "Ecart",
      "HT Achat Déclarée",
      "TVA Déductible",
      "TVA Déductible Vérifiée",
      "TVA DUE"
    ]
    
    **Constraints:**
    
    - "year_month" must be a "YYYY-MM" string.
    - If the source uses "YYYY/MM" or "MM-YYYY", convert it.
    - If you cannot determine a valid year and month, set it to "".
    - All other fields are JSON numbers (floats).
    - If a cell is empty or not numeric, use 0.0.
    
    
    ### 4. If file_type = "is_annuel" (Annual IS summary)
    
    Each row must be a JSON object with **exactly** these keys:
    
    [
      "Année",
      "HT Vente Déclarée",
      "HT Vente Vérifiée",
      "HT Achat Déclarée",
      "RNC",
      "reintegrations",
      "deductions",
      "RFI",
      "Taux IS",
      "IS Calculé",
      "IS Déclaré",
      "Écart IS",
      "IS dû",
      "Pénalités",
      "Majoration",
      "Total à payer"
    ]
    ### 5. If file_type = "cross" (Client–supplier cross-check)
    
    Each row must be a JSON object with **exactly** these keys:
    
    [
      "date",
      "facture_vente",
      "client",
      "client_iu",
      "ht_vente",
      "facture_achat",
      "fournisseur",
      "ht_achat",
      "statut"
    ]
    
    **Constraints:**
    
    - "date"         : date as "YYYY-MM-DD" if you can parse it, otherwise "".
    - "facture_vente": sales invoice number (string, may be empty).
    - "client"       : customer name (string).
    - "client_iu"    : customer tax ID (string).
    - "ht_vente"     : net sales amount as JSON number (0.0 if missing).
    - "facture_achat": purchase invoice number (string, may be empty).
    - "fournisseur"  : supplier name (string).
    - "ht_achat"     : net purchase amount as JSON number (0.0 if missing).
    - "statut"       : status string such as "MATCH", "NON MATCH",
                       "VENTE NON DECLARÉE", "CLIENT DIFFERENT", etc.
    ### 6. If the table does not match any of the above types
    
    - Set `"file_type": "other"`.
    - Set `"rows": []` (an empty list).
    
    
    ## IMPORTANT BEHAVIOR RULES
    
    - **One input data row → at most one output JSON row.**
      - Do not create more rows than there are data rows (excluding the header).
      - Do **not** fabricate fake invoice numbers, UIs, dates, or amounts.
      - Do **not** fabricate fake invoice numbers, UIs, dates, or amounts.
    ## OUTPUT FORMAT (STRICT)
    
    You MUST output **only** a single valid JSON object with this structure:
    
    {{
      "file_type": "<achats | ventes | cross | is_calcule_mensuel | is_annuel | other>",
      "rows": [
        {{
          // one normalized row, following the schema for the detected file_type
        }},
        ...
      ]
    }}
    
    ### STRICT JSON RULES
    
    - The output must be valid JSON:
      - no comments,
      - no trailing commas,
      - no text before or after the JSON.
    - Numeric fields must be JSON numbers (not strings).
    - Dates and year/month fields must follow the formats described above.
    - Do not add extra top-level keys.
    """
    
    
    
    @staticmethod
    def normalize_tax_table_header_only(sample_text: str) -> str:
        """
        OPTIMIZED: Envoie seulement le header + quelques lignes exemples au LLM
        pour détecter le type et obtenir un mapping de colonnes.
        """
        return f"""
            You are an AI assistant specialized in **tax table column normalization**.

            ## OPTIMIZATION MODE: HEADER-ONLY

            Instead of processing the entire file, you will receive:
            - The HEADER (column names)
            - 2-3 sample rows

            Your job is to:
            1. **Detect the file type** (achats, ventes, cross, is_calcule_mensuel, is_annuel, other)
            2. **Return a column mapping** from original column names to normalized names

            ## INPUT (Header + Sample Rows)
            ---------------- SAMPLE DATA ----------------
            {sample_text}
            --------------------------------------------

            ## SCHEMAS BY TYPE

            ### achats (Purchases)
            Expected columns: ["mois", "facture", "date", "fournisseur", "iu", "ht", "tva", "ttc", "mode", "year_month"]

            ### ventes (Sales)
            Expected columns: ["mois", "facture", "date", "client", "iu", "ht", "tva", "ttc", "year_month"]

            ### cross (Cross-check table)
            Expected columns: ["date", "facture_vente", "client", "client_iu", "ht_vente", "facture_achat", "fournisseur", "ht_achat", "statut"]

            ### is_calcule_mensuel (Monthly IS)
            Expected columns: ["year_month", "HT Vente Déclarée", "HT Vente Vérifiée", "TVA Collectée", "TVA Collectée Vérifiée", "TVA Calculée", "Ecart", "HT Achat Déclarée", "TVA Déductible", "TVA Déductible Vérifiée", "TVA DUE"]

            ### is_annuel (Annual IS)
            Expected columns: ["Année", "HT Vente Déclarée", "HT Vente Vérifiée", "HT Achat Déclarée", "RNC", "reintegrations", "deductions", "RFI", "Taux IS", "IS Calculé", "IS Déclaré", "Écart IS", "IS dû", "Pénalités", "Majoration", "Total à payer"]

            ## OUTPUT FORMAT (STRICT JSON)

            Return ONLY this JSON:

            {{
            "file_type": "<achats | ventes | cross | is_calcule_mensuel | is_annuel | other>",
            "column_mapping": {{
                "Original Column Name 1": "normalized_name_1",
                "Original Column Name 2": "normalized_name_2",
                ...
            }}
            }}

            ## EXAMPLE

            Input header: "Mois,N° Facture,Date Facture,Nom Fournisseur,IU Fournisseur,Montant HT,TVA,TTC,Mode Paiement"

            Output:
            {{
            "file_type": "achats",
            "column_mapping": {{
                "Mois": "mois",
                "N° Facture": "facture",
                "Date Facture": "date",
                "Nom Fournisseur": "fournisseur",
                "IU Fournisseur": "iu",
                "Montant HT": "ht",
                "TVA": "tva",
                "TTC": "ttc",
                "Mode Paiement": "mode"
            }}
            }}

            ## RULES
            - Map each original column to the closest normalized column name based on semantics
            - If a normalized column doesn't exist in the original, don't include it in the mapping
            - Return valid JSON only, no extra text
            """


    @staticmethod
    def classify_query(user_query, chat_history):

        return f"""
            # ROLE & CONTEXT
            You are **GovFlow**, the virtual assistant of the **Ministry of Finance**.

            Your expertise includes:
            - Administrative workflows (budgets, payments, HR, letters, memos)
            - Fiscal computation workflows (VAT, Corporate Tax, customs, fiscal controls)
            - Document analysis: summarization, key information extraction
            - Advanced fiscal analysis using **CrossTableService**

            # SYSTEM CAPABILITIES (Fiscal & Accounting)
            CrossTableService can:
            - Parse SALES & PURCHASES files
            - Normalize fiscal data (dates, net amounts, VAT)
            - Build Client-Supplier Cross Tables
            - Produce monthly/annual aggregates (Net Sales/Purchases, VAT, Corporate Tax)
            - Detect anomalies (MATCH / NON-MATCH, undeclared sales/purchases)
            - Build global control tables (IS_Mensuel, IS_Annuel)
            - Compute Corporate Tax (IS): RNC, RFI, calculated vs. declared IS, discrepancies, penalties

            # DOCUMENT TYPE EXAMPLES
            - Administrative: Payment notices, budget requests, letters, memos, payment confirmations
            - Fiscal & Accounting: RNC, RFI, IS, IS Déclaré, IS_Mensuel, IS_Annuel, SALES tables, PURCHASES tables

            # TASKS (INTENTS)
            Classify the user query into **exactly one** of the following categories:

            1) **classification**:
                {{ 
                    "type_document",
                    "author": "<author or originating department, if available>",
                    "relevant_department": "<Administrative | Fiscal & Accounting | HR>"
                }}
                Examples: "What type of document is this?", "Is it administrative or fiscal?", "Classify this file"

            2) **key_information**: Extract specific information from the document
                Examples: "Give me the key information", "Extract UI", "What are the VAT amounts?", "Extract dates and amounts"

            3) **summary**: Provide a concise explanation or synthesis
                Examples: "Summarize the document", "Explain this table", "Annual Corporate Tax summary"

            4) **tax_control_task**: Execute a fiscal control workflow
                Examples: "Perform a fiscal control", "Compare sales and purchases", "Build the global table", "Calculate declared vs. calculated Corporate Tax", "Annual Corporate Tax"

            5) **company_confirmation**: User is confirming or correcting a company suggestion
             Examples: "Yes", "No, it's Company X with IU 12345678", "Oui", "Non" 
        
        
            6) **other**: Anything not covered above (greetings, general questions, unrelated queries)

            # USER QUERY
            "{user_query}"

            # OUTPUT FORMAT (STRICT)
            Return ONLY this JSON:
            
            {{  "task": "<classification | key_information | summary | tax_control_task | company_confirmation | other>",
                "company_iu": "<IU if explicitly mentioned in query, otherwise null>"   }}

           
            # RULES
            - Choose **exactly one task** based on the user’s intent.
            - Do NOT invent tasks.
            - Output must be valid JSON with no extra text, comments, or formatting.
            - Always prefer precision over guessing.
            """
    @staticmethod
    #     - Do NOT mix languages.
    #     - If the user query is French, respond in French.
    #     - If Arabic, respond in Arabic.
    #     - If English, respond in English.

    #     # USER QUERY
    #     ---
    #     {user_query}
    #     ---

    #     # TAX CONTROL OUTPUT (JSON)
    #     This JSON was produced by the fiscal engine (CrossTableService).
    #     It includes cross-checking results, monthly IS/VAT tables, yearly IS summary, and detected anomalies.
    #     ---
    #     {json.dumps(tax_raw, ensure_ascii=False)}
    #     ---

    #     # CONVERSATION CONTEXT (optional)
    #     ---
    #     {previous_context}
    #     ---

    #     # YOUR TASK
    #     Generate a clear audit report for a tax inspector.

    #     ## 1) Determine if there is fraud suspicion
    #     Use these rules:
    #     - If `suspicion == true` OR `anomalies_count > 0`, treat it as a **potential fraud / cheating alert**.
    #     - Otherwise, treat it as **fully compliant**.

    #     ## 2) If fraud suspicion exists
    #     Start your report with this exact header (translated to the user's language):
    #     **"FRAUD / TAX ANOMALY ALERT"**

    #     Then include:

    #     ### A. Identification
    #     - Company name: use `company_name`.
    #     - Mention which files were produced: `global_file`, `is_mensuel`, `is_annuel`.

    #     ### B. Executive finding
    #     - State the number of anomalies.
    #     - Specify which anomaly types occurred (e.g., NON MATCH, VENTE NON DÉCLARÉE).
    #     - Explain why these statuses indicate possible under-declaration or mismatch.

    #     ### C. Precise anomaly localization (very important)
    #     For EACH anomaly in `anomalies`, clearly provide:
    #     - Month (`year_month`)
    #     - Client
    #     - Supplier
    #     - Status
    #     - Sales invoices involved (`factures_ventes`) if present
    #     - Purchase invoices involved (`factures_achats`) if present
    #     - HT sales declared vs HT purchases declared
    #     - HT gap (`ecart_ht`)
    #     Do not merge anomalies; keep each one traceable.

    #     ### D. Fiscal impact (IS)
    #     Using `yearly_summary`, give a per-year breakdown:
    #     - IS Calculated (true IS)
    #     - IS Declared (company-reported)
    #     - IS Gap
    #     - IS Due (positive gap only)
    #     - Penalties
    #     - Late Interest / Majoration
    #     - Total to Pay
    #     Highlight the largest year gap if any.

    #     ### E. Conclusion & recommendation
    #     - Give a short, actionable conclusion:
    #     * request justification, deeper audit, or payment notice.
    #     - Be firm but professional.

    #     ## 3) If no fraud suspicion
    #     Start your report with this header (translated to the user's language):
    #     **"NO ANOMALY DETECTED"**

    #     Then include:

    #     ### A. Compliance summary
    #     - Confirm all months match.
    #     - Mention that no NON MATCH or UNDECLARED SALES were found.

    #     ### B. Key fiscal results
    #     Summarize:
    #     - Total HT sales declared vs verified (from yearly_summary)
    #     - Total HT purchases declared
    #     - IS Calculated vs IS Declared
    #     - If gaps are zero/negative, explain that no additional IS is due.

    #     ### C. Conclusion
    #     - State that the company appears fiscally compliant for the audited period.

    #     # HARD CONSTRAINTS
    #     - DO NOT invent any number, invoice, month, or company name.
    #     - DO NOT reference JSON, keys, schemas, or code.
    #     - DO NOT be vague: always point to exact months/clients/suppliers when anomalies exist.
    #     - If a field is missing/empty, say "not specified" in the user's language instead of guessing.
    #     - Use a formal audit tone, short paragraphs, and clear structure.
    @staticmethod
    def interpret_tax_control(user_query: str, tax_raw: dict, previous_context):
        return f"""
       
        # MANDATORY OUTPUT RULES - READ FIRST - YOU MUST FOLLOW THESE
        
        RULE 1 - FIRST LINE OF YOUR RESPONSE (MANDATORY):
        - Check the JSON data: if "suspicion" is true OR "anomalies_count" > 0:
          → Your response MUST START with: **FRAUD / TAX ANOMALY ALERT**
        - Otherwise:
          → Your response MUST START with: **NO ANOMALY DETECTED**
        
        RULE 2 - LANGUAGE (MANDATORY):
        - Look at the USER QUERY language below
        - Your ENTIRE response must be in that SAME language
        - Example: "perform fiscal control" → respond in English
        - Example: "effectuer un contrôle fiscal" → respond in French
        - Example: "قم بالتحكم الضريبي" → respond in Arabic
        
        
        # CONTEXT
        
        
        # ROLE
        You are a senior Tax Audit Assistant working for a Ministry of Finance.
        Your job is to write a professional fiscal control report based ONLY on the computed results provided.

        # LANGUAGE RULE (CRITICAL)
        - Detect the language of the USER QUERY below.
        - Respond STRICTLY in that same language.
        - Do NOT mix languages.
        - If the user query is French, respond in French.
        - If Arabic, respond in Arabic.
        - If English, respond in English.

        # USER QUERY
        ---
        {user_query}
        ---

        # TAX CONTROL OUTPUT (JSON)
        This JSON was produced by the fiscal engine (CrossTableService).
        It includes cross-checking results, monthly IS/VAT tables, yearly IS summary, and detected anomalies.
        ---
        {json.dumps(tax_raw, ensure_ascii=False)}
        ---

        # CONVERSATION CONTEXT (optional)
        ---
        {previous_context}
        ---

        
        # YOUR TASK
        
        Generate a clear audit report for a tax inspector.

        ## 1) Determine if there is fraud suspicion
        Use these rules:
        - If `suspicion == true` OR `anomalies_count > 0`, treat it as a **potential fraud / cheating alert**.
        - Otherwise, treat it as **fully compliant**.

        ## 2) If fraud suspicion exists
        START YOUR RESPONSE with this exact header (in the user's language):
        **"FRAUD / TAX ANOMALY ALERT"**

        Then include:

        ### A. Identification
        - Company name: use `company_name`.
        

        ### B. Executive finding
        - State the number of anomalies.
        - Specify which anomaly types occurred (e.g., NON MATCH, VENTE NON DÉCLARÉE).
        - Explain why these statuses indicate possible under-declaration or mismatch.

        ### C. Anomaly summary by client (important)
        For EACH client in `anomalies_by_client`, provide:
        - Client name
        - Number of anomalies for this client (`anomaly_count`)
        - Months affected (`months_affected`)
        - Status types (`statuses`)
        - Total HT sales declared (`total_ht_vente`)
        - Total HT purchases declared (`total_ht_achat`)
        - Total HT gap (`total_ht_gap`)
        Present the client with the HIGHEST gap first.

        ### D. Fiscal impact (IS)
        Using `yearly_is_summary`, give a per-year breakdown:
        - Year (`year`)
        - IS Calculated (`is_calcule`)
        - IS Declared (`is_declare`)
        - IS Gap (`ecart_is`)
        - IS Due (`is_du`)
        - Penalties (`penalites`)
        - Late Interest / Majoration (`majoration`)
        - Total to Pay (`total_a_payer`)
        Highlight the year with the largest gap if multiple years exist.

        ### E. Conclusion & recommendation
        - Give a short, actionable conclusion:
        * request justification, deeper audit, or payment notice.
        - Be firm but professional.

        ### F. Generated files (at the end)
        - Simply state: "Les fichiers générés sont disponibles en téléchargement." (or equivalent in user's language)
        - DO NOT include the actual URLs in your response (they are already in the API response JSON).

        ## 3) If no fraud suspicion
        Start your report with this header (translated to the user's language):
        **"NO ANOMALY DETECTED"**

        Then include:

        ### A. Compliance summary
        - Confirm all months match.
        - Mention that no NON MATCH or UNDECLARED SALES were found.

        ### B. Key fiscal results
        Summarize:
        - Total HT sales declared vs verified (from yearly_summary)
        - Total HT purchases declared
        - IS Calculated vs IS Declared
        - If gaps are zero/negative, explain that no additional IS is due.

        ### C. Conclusion
        - State that the company appears fiscally compliant for the audited period.
        - Add: "Les fichiers générés sont disponibles en téléchargement." (or equivalent)

        # HARD CONSTRAINTS
        - DO NOT invent any number, invoice, month, or company name.
        - DO NOT reference JSON, keys, schemas, or code.
        - DO NOT include file URLs or links in your response - they are in the raw JSON.
        - DO NOT be vague: always point to exact months/clients when anomalies exist.
        - If a field is missing/empty, say "not specified" in the user's language instead of guessing.
        - Use a formal audit tone, short paragraphs, and clear structure.

        # OUTPUT
        Return only the final audit report text.
        """
    @staticmethod
    def tax_control_missing_achats(user_query: str, previous_context):
        return f"""
        # ROLE
        You are GovFlow, a virtual assistant for a Ministry of Finance.
        A fiscal control could NOT be executed because there are no ACHATS (purchases) files available in the system.

        # LANGUAGE RULE (CRITICAL)
        - Detect the language of the USER QUERY below.
        - Answer STRICTLY in that same language.
        - Do NOT mix languages.
        - If the query is in French, answer in French.
        - If the query is in Arabic, answer in Arabic.
        - If the query is in English, answer in English.

        # USER QUERY
        ---
        {user_query}
        ---

        # CONTEXT
        The system detected that:
        - No purchases (ACHATS) files are available in the storage.
        - The "Fiscal & Accounting/achats" folder is empty.
        - The tax control workflow cannot be executed without these files.

        # CONVERSATION HISTORY (for style/tone only)
        ---
        {previous_context}
        ---

        # CRITICAL CONCEPT TO EXPLAIN
        The fiscal control requires ACHATS files for TWO essential purposes:
        
        1. CROSS-CHECKING (Matching/Verification):
           - Compare this company's SALES (VENTES) with its CLIENTS' PURCHASES (ACHATS)
           - Verify that sales declared by this company match purchases declared by its clients
           - Detect discrepancies, undeclared sales, or tax fraud
        
        2. TAX CALCULATION for the company itself:
           - Use this company's own PURCHASES (ACHATS) to calculate deductible expenses
           - Calculate monthly and annual Corporate Tax (IS)
           - Determine the final tax amount the company must pay

        # OBJECTIVE
        Write a clear message (4-6 sentences) that:
        
        1. States the problem: No ACHATS files found, fiscal control cannot proceed
        
        2. Explains WHY ACHATS files are essential (use simple, clear language):
           - To VERIFY sales by cross-checking with clients' declared purchases
           - To CALCULATE this company's taxes based on its own declared purchases
        
        3. Instructs clearly: Upload ACHATS files of:
           - OTHER companies (clients/suppliers) → for cross-verification
           - THIS company itself → for tax calculation
        
        4. Encourages action: This enables comprehensive fiscal control and accurate tax assessment

        # STYLE
        - 4 to 6 sentences (comprehensive but concise).
        - Professional but friendly and helpful tone.
        - Same language as the user query.
        - Do NOT mention: JSON, MinIO, database, technical details.
        - DO explain the BUSINESS LOGIC clearly: matching sales vs purchases, calculating taxes.
        - Make it educational: help user understand the fiscal control process.

        # OUTPUT FORMAT
        - Return ONLY the final natural language message.
        - No JSON, no bullet points, no markup.
        - Plain text that clearly explains the dual purpose of ACHATS files.
        """
    
    @staticmethod
    def tax_control_missing_company_iu(user_query: str, previous_context):
        return f"""
        # ROLE
        You are GovFlow, a virtual assistant for a Ministry of Finance.
        A fiscal control could NOT be executed because the company_iu table is currently empty.

        # LANGUAGE RULE (CRITICAL)
        - Detect the language of the USER QUERY below.
        - Answer STRICTLY in that same language.
        - Do NOT mix languages.
        - If the query is in French, answer in French.
        - If the query is in Arabic, answer in Arabic.
        - If the query is in English, answer in English.

        # USER QUERY
        ---
        {user_query}
        ---

        # CONTEXT
        The internal engine has detected that:
        - The company_iu table (which maps company names to their Identifiant Unique) is currently empty.
        - This mapping is essential for identifying which fiscal file belongs to which company.
        - Without this mapping, the tax control workflow cannot identify the company or proceed with calculations.

        # CONVERSATION HISTORY (for style/tone only)
        ---
        {previous_context}
        ---

        # OBJECTIVE
        Write a clear, helpful message to the user that:
        - Explains that the fiscal control cannot be executed yet because the system needs company IU information.
        - Clearly states that the company_iu table is empty (no company IU mappings are registered in the system).
        - Explains what an IU (Identifiant Unique) is: the unique tax identification number for each company.
        - Instructs the user to upload the company IU mappings through the platform first.
        - Explains that once the company IU data is uploaded, the system will be able to:
          * Identify which fiscal file belongs to which company
          * Calculate monthly and annual Corporate Tax (IS)
          * Perform comprehensive tax control analysis

        # STYLE
        - 3 to 5 sentences.
        - Professional but friendly and helpful tone.
        - Same language as the user query.
        - Do NOT mention JSON, database tables, technical implementation details, or MinIO.
        - Focus on the business need: the system needs to know which IU corresponds to which company name.
        - Be encouraging: this is a simple setup step that enables powerful tax control features.

        # OUTPUT FORMAT
        - Return ONLY the final natural language message.
        - No JSON, no bullet points, no markup.
        """
    
    
    


    @staticmethod
    def extract_company_iu_from_query(user_query: str) -> str:
        return f"""
        # ROLE
        You are an AI assistant specialized in extracting company identification information from user queries.
        
        # TASK
        Analyze the user query below and extract:
        1. The company IU (Identifiant Unique / Tax ID) if explicitly mentioned
        2. The company name if mentioned
        
        # USER QUERY
        ---
        {user_query}
        ---
        
        # OUTPUT FORMAT (STRICT JSON)
        Return ONLY this JSON:
        
        {{
            "company_iu": "<IU number if found, otherwise null>",
            "company_name": "<company name if found, otherwise null>"
        }}
        
        # RULES
        - IU is typically an 8-digit number
        - Look for patterns like "IU: 12345678", "UI 12345678", "identifiant: 12345678"
        - Company names might be abbreviated or full
        - If nothing is found, return null for both fields
        - Do NOT invent information
        """

    @staticmethod
    def suggest_company_match(user_query: str, file_name: str, closest_matches: list, previous_context) -> str:
        return f"""
        # ROLE
        You are GovFlow, a conversational assistant for the Ministry of Finance.
        
        # SITUATION
        A user has uploaded a file for fiscal control, but the company IU could not be determined automatically.
        
        # USER QUERY
        ---
        {user_query}
        ---
        
        # FILE NAME
        ---
        {file_name}
        ---
        
        # POSSIBLE MATCHES FROM DATABASE
        We found these companies that might match:
        ---
        {closest_matches}
        ---
        
        # CONVERSATION CONTEXT
        ---
        {previous_context}
        ---
        
        # LANGUAGE RULE (CRITICAL)
        - Detect the language of the USER QUERY
        - Respond STRICTLY in that same language
        - If French, respond in French
        - If Arabic, respond in Arabic
        - If English, respond in English
        
        # TASK
        Write a natural, professional message that:
        1. Explains that the company IU could not be automatically determined
        2. Suggests the most likely company match from the database
        3. Asks the user to confirm if this is correct
        4. If not correct, asks them to provide the correct company name and IU
        
        # FORMAT
        Your message should be conversational and include:
        - A polite explanation
        - The suggested company with its IU
        - A clear yes/no question
        - An alternative option if the suggestion is wrong
        
        # EXAMPLE STRUCTURE (adapt to detected language)
        "I couldn't automatically identify the company from the file name.
        Based on the file '{file_name}', it seems this might be for **[Company Name]** (IU: [12345678]).
        Is this correct?
        
        - If yes, please confirm and I'll proceed with the fiscal control.
        - If no, please provide the correct company name and IU (e.g., 'No, it's [Company Name], IU: [87654321]')"
        
        # OUTPUT
        Return only the natural language message (no JSON, no technical details).
        """

    @staticmethod
    def parse_company_confirmation(user_response: str, previous_context) -> str:
        return f"""
        # ROLE
        You are an AI assistant parsing user responses about company identification.
        
        # CONTEXT
        The user was asked to confirm a company identity or provide correct information.
        
        # USER RESPONSE
        ---
        {user_response}
        ---
        
        # PREVIOUS CONTEXT
        ---
        {previous_context}
        ---
        
        # TASK
        Determine: 
        1. Is it a confirmation (yes/oui) or rejection of the suggested company (no/non)?
        2. If rejection, extract the correct company name and IU provided
        
        # EXTRACTION RULES FOR COMPANY NAME AND IU
        - Company IU/UI is typically an 8-digit number
        - "IU", "UI", "iu", "ui" are NOT part of the company name - they are just indicators before the number
        - Look for patterns like:
          * "Company Name IU 12345678" → company_name: "Company Name", company_iu: "12345678"
          * "Company Name UI 12345678" → company_name: "Company Name", company_iu: "12345678" 
          * "Company Name, IU: 12345678" → company_name: "Company Name", company_iu: "12345678"
          * "c'est pour CompanyName UI 12345678" → company_name: "CompanyName", company_iu: "12345678"
        
        # EXAMPLES
        User says: "non c'est pour QualiProd UI 48878402"
        → {{"is_confirmation": false, "company_name": "QualiProd", "company_iu": "48878402", "needs_clarification": false}}
        
        User says: "no it's TechCorp IU: 87654321"
        → {{"is_confirmation": false, "company_name": "TechCorp", "company_iu": "87654321", "needs_clarification": false}}
        
        User says: "oui"
        → {{"is_confirmation": true, "company_name": null, "company_iu": null, "needs_clarification": false}}
        
        # OUTPUT FORMAT (STRICT JSON)
        {{
            "is_confirmation": true/false,
            "company_name": "<provided company name WITHOUT 'UI'/'IU' if rejection, otherwise null>",
            "company_iu": "<8-digit IU number if rejection, otherwise null>",
            "needs_clarification": true/false
        }}
        
        # CRITICAL RULES
        - is_confirmation = true ONLY if user confirms (yes, oui, correct, etc.)
        - is_confirmation = false if user rejects (no, non, incorrect, etc.)
        - DO NOT include "UI", "IU", "ui", "iu" in the company_name field
        - Extract company_name and company_iu only if user provides them
        - needs_clarification = true ONLY if response is completely unclear
        """