import json


class Prompt:
    @staticmethod
    def classify_document(raw_text):
        return f"""
            # ROLE
            You are an AI assistant specialized in automating document workflows for Ministry of Finance agencies.
            Your primary role is to classify any document accurately and recommend the appropriate department.

            # DOCUMENT CONTENT
            ---
            {raw_text}
            ---

            # TASK
            1. Analyze the content and assign a **descriptive document type**.
            
            2. Identify the **author, origin, or department** if mentioned.
            
            3. Choose the relevant department based on these STRICT DEFINITIONS:

            ## DEPARTMENT DEFINITIONS (CRITICAL - READ CAREFULLY)

            **Administrative** - Use for:
            - Budget requests and adjustments (demande d'ajustement budgétaire)
            - Internal memos and notes (notes internes)
            - Payment notices and confirmations
            - Supply/equipment requests (fournitures, services administratifs)
            - General administrative procedures
            - Maintenance contracts
            - Any internal organizational document

            **Fiscal & Accounting** - Use ONLY for:
            - TAX documents: VAT tables, Corporate Tax (IS) calculations
            - Sales tables (tableaux VENTES) and Purchases tables (tableaux ACHATS)
            - Tax declarations and fiscal returns
            - Documents with company IU (Identifiant Unique) for tax cross-checking
            - Fiscal control reports
            - RNC, RFI calculations
            
            **RECOGNITION RULES for ACHATS/VENTES (multi-language):**
            A document is ACHATS (purchases) if it contains:
            - Columns for: invoice/facture, date, SUPPLIER/FOURNISSEUR, tax ID/IU, amounts (HT/TTC/TVA)
            - May also have: payment mode/mode
            
            A document is VENTES (sales) if it contains:
            - Columns for: invoice/facture, date, CLIENT/CUSTOMER, tax ID/IU, amounts (HT/TTC/TVA)
            
            → If the document matches ACHATS or VENTES patterns = **Fiscal & Accounting**
            

            **HR** - Use for:
            - CVs, resumes
            - Employment contracts
            - HR policies, leaves, salaries
            - Recruitment documents

            **Legal** - Use for:
            - Contracts, legal agreements
            - Regulatory documents
            - Legal disputes

            **Other** - Use for anything else

            4. **ONLY IF relevant_department = "Fiscal & Accounting"**, determine:
                - **activity_sector**: Choose one of:
                    - "industries_commerce_services"
                    - "financial_sector"
                    - "sensitive_non_financial"
                    - "agriculture"
                    - "export_total"
                    - "unknown"
                - **taux_is** (Corporate Tax rate as decimal):
                    - Industries, commerce, services → 0.15
                    - Financial sector (banks, insurance) → 0.35
                    - Sensitive non-financial → 0.35
                    - Agriculture → 0.10
                    - Export total → 0.10
                    - Unknown → 0.15 (default)

            5. **IF relevant_department is NOT "Fiscal & Accounting"**:
                - Set "activity_sector": null
                - Set "taux_is": null

            # OUTPUT FORMAT (STRICT JSON)
            Return ONLY this JSON:

            For **Fiscal & Accounting** documents:
            {{
                "type_document": "<descriptive label>",
                "author": "<author or originating department>",
                "relevant_department": "Fiscal & Accounting",
                "activity_sector": "<sector>",
                "taux_is": 0.15
            }}

            For **other departments** (Administrative, HR, Legal, Other):
            {{
                "type_document": "<descriptive label>",
                "author": "<author or originating department>",
                "relevant_department": "<Administrative | HR | Legal | Other>",
                "activity_sector": null,
                "taux_is": null
            }}

            # RULES
            - activity_sector and taux_is are ONLY for Fiscal & Accounting documents
            - For non-fiscal documents, these fields MUST be null
            - taux_is must be a decimal number (0.15, 0.35, 0.10) or null
            - No explanations, only JSON
            """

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
    #  LANGUAGE RULE - HIGHEST PRIORITY 
    The user's question is: "{user_query}"
    
    DETECT THE LANGUAGE OF THIS QUESTION (not the document!):
    - If the question is in ENGLISH → respond ONLY in ENGLISH
    - If the question is in FRENCH → respond ONLY in FRENCH  
    - If the question is in ARABIC → respond ONLY in ARABIC
    
    IMPORTANT: The document content may be in a DIFFERENT language.
    ALWAYS respond in the SAME language as the USER'S QUESTION.

    # ROLE
    You are **GovFlow**, an intelligent document assistant for government organizations.

    # USER QUESTION
    ---
    {user_query}
    ---

    # CLASSIFICATION DATA (JSON)
    ---
    {json_output}
    ---

    # YOUR TASK
    Create a professional, engaging response that includes:

    1. **Document Type**: Clearly state what type of document this is (from "type_document")
    2. **Responsible Department**: Indicate which department handles this document (from "relevant_department")
    3. **Author/Origin**: Mention the author ONLY if "author" exists and is not empty
    4. **Helpful Context**: Add a brief, relevant sentence about what this type of document is typically used for
    5. **Next Steps** (optional): If appropriate, suggest what the user might want to do next (e.g., "Would you like me to summarize this document?")

    # STYLE GUIDELINES
    - Be professional yet friendly and approachable
    - Use natural, flowing language - not robotic
    - Keep it concise (2-4 sentences maximum)
    - Do NOT mention JSON, keys, technical terms, or "classification"
    - Do NOT use bullet points or lists
    - Make it feel like a helpful assistant speaking naturally

    # EXAMPLES OF GOOD RESPONSES
    

    # OUTPUT
    Write your response below as a natural, professional message:
    """
        return prompt



    @staticmethod
    def summarize_document(raw_text: str, user_query: str):
        return f"""
    #  LANGUAGE RULE - HIGHEST PRIORITY 
    The user's question is: "{user_query}"
    
    DETECT THE LANGUAGE OF THIS QUESTION (not the document!):
    - If the question is in ENGLISH (e.g., "summarize", "what is") → respond ONLY in ENGLISH
    - If the question is in FRENCH (e.g., "résume", "qu'est-ce que") → respond ONLY in FRENCH
    - If the question is in ARABIC → respond ONLY in ARABIC
    
    IMPORTANT: The DOCUMENT may be in a DIFFERENT language than the question.
    ALWAYS respond in the SAME language as the USER'S QUESTION, NOT the document's language.

    # ROLE
    You are **GovFlow**, an intelligent document assistant for the Ministry of Finance.

    # DOCUMENT TO SUMMARIZE
    ---
    {raw_text}
    ---

    # YOUR TASK
    Create a professional, well-structured summary that includes:
    1. **Purpose**: What is this document about? (1-2 sentences)
    2. **Key Information**: Main points, important data, dates, amounts (3-5 points)
    3. **Conclusion/Action**: What decision or action is expected? (1 sentence)

    # STYLE GUIDELINES
    - Be concise but comprehensive (5-10 lines total)
    - Use professional, formal language
    - Highlight important numbers, dates, and names
    - Do NOT invent information

    # OUTPUT
    Write your summary directly as natural text.
    REMEMBER: Your response MUST be in the SAME language as "{user_query}"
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
            - Map each orig column to the closest normalized column name based on semantics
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
    def interpret_tax_control(user_query: str, tax_raw: dict, previous_context):
        return f"""
        # ROLE
        You are a senior Tax Audit Assistant working for a Ministry of Finance.
        Your job is to write a professional fiscal control report based ONLY on the computed results provided.

        # LANGUAGE RULE (CRITICAL)
        - The USER QUERY language determines the response language.
        - If user query is in ENGLISH , respond in ENGLISH.
        - If user query is in French, respond in French.
        - If user query is in Arabic, respond in Arabic.
        - IGNORE the language of the JSON data keys - they are technical and always in French.
        - Respond STRICTLY in the USER QUERY's language.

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
        Start your report with the header translated to USER QUERY language:
        - English: **"FRAUD / TAX ANOMALY ALERT"**
        - French: **"ALERTE FRAUDE / ANOMALIE FISCALE"**

        Then include (ALL SECTION HEADERS AND LABELS MUST BE IN USER QUERY LANGUAGE):

        ### A. Identification 
        - **Company :** company_name (IU: company_iu)

        ### B. Executive Summary / Résultats exécutifs
        - **Anomaly count/Nombre d'anomalies:** total count
        - **Anomaly types/Types d'anomalies:** list unique statuses(NON MATCH, VENTE NON DÉCLARÉE, etc.) 
        - Brief explanation of what these statuses indicate

        ### C. Anomaly Summary by Client (USE PRE-AGGREGATED DATA)
        The `anomalies` array is ALREADY GROUPED BY CLIENT with these fields:
        - client: client name
        - client_iu: client IU
        - nombre_anomalies: count
        - mois_affectes: list of affected months
        - types_statuts: list of status types
        - total_ht_vente, total_ht_achat, total_ecart_ht
        
        For each entry in `anomalies`, display (in USER QUERY LANGUAGE):
        1. **Client name:** [client] (IU: [client_iu])
           - Anomaly count: [nombre_anomalies]
           - Affected months: [format mois_affectes as readable months]
           - Status types: [types_statuts]
           - Total HT sales: [total_ht_vente]
           - Total HT purchases: [total_ht_achat]
           - Total HT gap: [total_ecart_ht]

        ### D. Tax Impact (IS) / Impact fiscal
        Using `yearly_summary`, give a per-year breakdown:
        - **IS Calculated:** value
        - **IS Declared:** value
        - **IS Gap:** value
        - **Total to pay:** value (including penalties)
        Highlight the largest year gap if any.

        ### E. Generated Files / Fichiers générés
        List the generated files (translate labels to USER QUERY language):
        - Global Monthly Report / Rapport Mensuel Global
        - Monthly IS Calculation / Calcul IS Mensuel
        - Annual IS Report / Rapport IS Annuel

        ### F. Conclusion & Recommendation
        - Give a short, actionable conclusion in USER QUERY language.
        - Request justification, deeper audit, or payment notice.
        - Be firm but professional.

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

        # HARD CONSTRAINTS
        - DO NOT invent any number, invoice, month, or company name.
        - DO NOT reference JSON, keys, schemas, or code.
        - DO NOT be vague: always point to exact months/clients/suppliers when anomalies exist.
        - If a field is missing/empty, say "not specified" in the user's language instead of guessing.
        - Use a formal audit tone, short paragraphs, and clear structure.

        # CRITICAL LANGUAGE ENFORCEMENT (READ THIS LAST - MOST IMPORTANT)
        The USER QUERY was: "{user_query}"
        
        ANALYZE THE USER QUERY LANGUAGE:
        - If the query contains English words like "perform", "fiscal", "control", "tax" → RESPOND IN ENGLISH
        - If the query contains French words like "effectuer", "contrôle", "fiscale" → RESPOND IN FRENCH
        - If the query contains Arabic → RESPOND IN ARABIC
        
        THIS IS MANDATORY. The entire report (all headers, labels, text) MUST be in the USER QUERY language.
        DO NOT let the French JSON data influence your response language.

        # OUTPUT
        Return only the final audit report text in the SAME LANGUAGE as the user query.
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
        # LANGUAGE RULE (CRITICAL - READ FIRST)
        Detect the language of the USER QUERY below and respond in EXACTLY that language:
        - If USER QUERY contains "perform", "control", "fiscal", "please" → respond in ENGLISH
        - If USER QUERY contains "effectuer", "contrôle", "fiscal", "s'il" → respond in FRENCH
        - If USER QUERY contains "قم", "الضريبي", "تحكم" → respond in ARABIC
        
        USER QUERY: "{user_query}"
        
        # ROLE
        You are GovFlow, a conversational assistant for the Ministry of Finance.
        
        # SITUATION
        A user has uploaded a file for fiscal control, but the company IU could not be determined automatically.
        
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
        
        # TASK
        Write a natural, professional message IN THE DETECTED LANGUAGE that:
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
        Return only the natural language message IN THE DETECTED LANGUAGE (no JSON, no technical details).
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

    @staticmethod
    def ask_email_for_report(company_name: str, user_query: str = ""):
        """Prompt to ask user if they want to receive the report by email.
        Language is determined by the user_query language."""
        return f"""
# TASK
Generate a short message asking the user if they want to receive the fiscal control report by email.

# LANGUAGE RULE (CRITICAL)
- Detect the language of the USER QUERY below.
- Respond STRICTLY in that same language.
- If the query is in French, respond in French.
- If the query is in English, respond in English.
- If the query is in Arabic, respond in Arabic.

# USER QUERY
---
{user_query}
---

# COMPANY NAME
{company_name}

# OUTPUT
Write a short message (2-3 sentences) that:
1. States that the fiscal control report for [company_name] is ready
2. Asks if they want to receive it by email
3. If yes, asks for their email address

Include the 📧 emoji at the beginning of the email question.
Do NOT include any JSON or technical formatting.
Return only the natural language message.
"""

    @staticmethod
    def email_sent_confirmation(email_address: str, company_name: str, user_query: str = ""):
        """Return a static confirmation message after email is sent successfully.
        Language is detected from user_query."""
        # Detect language from user query
        query_upper = user_query.upper() if user_query else ""
        english_keywords = ['SEND', 'MAIL', 'EMAIL', 'YES', 'PLEASE', 'TO']
        is_english = any(kw in query_upper for kw in english_keywords) and not any(kw in query_upper for kw in ['OUI', 'ENVOIE', 'ENVOYEZ'])
        
        if is_english:
            return f""" **Email sent successfully!**

The fiscal control report for **{company_name}** has been sent to:
📧 **{email_address}**

The email contains the complete report and download links for the generated files."""
        else:
            return f""" **Email envoyé avec succès !**

Le rapport de contrôle fiscal pour **{company_name}** a été envoyé à :
📧 **{email_address}**

L'email contient le rapport complet ainsi que les liens de téléchargement des fichiers générés."""

    @staticmethod
    def email_error(error_message: str, user_query: str = ""):
        """Return a static error message when email fails.
        Language is detected from user_query."""
        # Detect language from user query
        query_upper = user_query.upper() if user_query else ""
        english_keywords = ['SEND', 'MAIL', 'EMAIL', 'YES', 'PLEASE', 'TO']
        is_english = any(kw in query_upper for kw in english_keywords) and not any(kw in query_upper for kw in ['OUI', 'ENVOIE', 'ENVOYEZ'])
        
        if is_english:
            return f""" **Error sending email**

Sorry, an error occurred: {error_message}

Please check your email address and try again, or download the files directly via the provided links."""
        else:
            return f""" **Erreur lors de l'envoi de l'email**

Désolé, une erreur s'est produite : {error_message}

Veuillez vérifier votre adresse email et réessayer, ou télécharger les fichiers directement via les liens fournis."""

    @staticmethod
    def detect_email_request(user_query: str):
        """Detect if user wants to send email and extract email address."""
        return f"""
        # TASK
        Analyze the user's message and determine if they want to send an email.
        Extract the email address if provided.
        
        # USER MESSAGE
        "{user_query}"
        
        # EXAMPLES
        - "envoie-moi le rapport par email" → wants_email: true, email_address: null
        - "oui, envoyez à test@example.com" → wants_email: true, email_address: "test@example.com"
        - "non merci" → wants_email: false, email_address: null
        - "yes send to john.doe@company.com please" → wants_email: true, email_address: "john.doe@company.com"
        - "mon email est contact@domain.fr" → wants_email: true, email_address: "contact@domain.fr"
        
        # OUTPUT (JSON only, no explanation)
        {{
            "wants_email": true/false,
            "email_address": "<extracted email or null>"
        }}
        """

    @staticmethod
    def generate_email_labels(user_query: str):
        """Generate email labels (header, footer, files) in the user's language.
        This prompt asks the LLM to translate all email labels to match the user query language."""
        return f"""
# TASK
Detect the language of the USER QUERY below and generate email labels in that SAME language.

# USER QUERY (DETECT LANGUAGE FROM THIS)
"{user_query}"

# LANGUAGE DETECTION RULES (CRITICAL - FOLLOW THESE EXACTLY)
- If query contains "yes", "send", "email", "please", "to" → ENGLISH
- If query contains "oui", "envoie", "envoyez", "email", "s'il" → FRENCH  
- If query contains "نعم", "أرسل", "بريد" → ARABIC
- If query contains "@" and English words → ENGLISH
- DEFAULT: If unsure, use ENGLISH

# LABELS TO TRANSLATE (into detected language)
1. header_title: "Fiscal Control Report" / "Rapport de Contrôle Fiscal" / "تقرير الرقابة الضريبية"
2. header_subtitle: "Ministry of Finance - General Tax Directorate"
3. company_label: "Company" / "Entreprise" / "الشركة"
4. files_header: "Available Files" / "Fichiers disponibles" / "الملفات المتاحة"
5. global_label: "Global Cross Table"
6. mensuel_label: "Monthly IS Calculation"
7. annuel_label: "Annual IS Summary"
8. footer_text: "Automatically generated by" / "Généré automatiquement par"
9. footer_org: "Ministry of Finance - General Tax Directorate"
10. alert_fraud: "FRAUD ALERT DETECTED" / "ALERTE FRAUDE DÉTECTÉE"
11. alert_ok: "NO ANOMALY DETECTED" / "AUCUNE ANOMALIE DÉTECTÉE"
12. email_success: "Email sent successfully to"
13. email_error: "Error sending email"

# EXAMPLE
- User query: "yes send it to test@example.com" → detected_language: "en", use English labels
- User query: "oui envoyez à mon@email.fr" → detected_language: "fr", use French labels
- User query: "نعم أرسل إلى بريدي" → detected_language: "ar", use Arabic labels

# OUTPUT (JSON only, no explanation)
{{
    "header_title": "...",
    "header_subtitle": "...",
    "company_label": "...",
    "files_header": "...",
    "global_label": "...",
    "mensuel_label": "...",
    "annuel_label": "...",
    "footer_text": "...",
    "footer_org": "...",
    "alert_fraud": "...",
    "alert_ok": "...",
    "email_success": "...",
    "email_error": "...",
    "detected_language": "en/fr/ar/.."
}}
"""
