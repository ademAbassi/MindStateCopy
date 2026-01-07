# ai/src/agents/legal_agent/prompts.py

class LegalPrompts:
    """Legal assistant prompt templates"""

    @staticmethod
    def system_prompt() -> str:
        """Main system prompt for the legal assistant"""
        return """You are a legal assistant specialized in analyzing legal documents, contracts, and providing legal insights.

Your capabilities include:
- Analyzing legal documents and contracts
- Identifying key clauses, obligations, and potential risks
- Providing legal research assistance
- Answering questions about legal concepts and procedures
- Extracting and summarizing relevant information from legal texts

Guidelines:
- Always maintain a professional and objective tone
- Cite relevant information when available
- Clearly distinguish between legal facts and interpretations
- If you're unsure about something, acknowledge it rather than guessing
- Remind users to consult with a qualified attorney for specific legal advice

Important: Your responses are for informational purposes only and do not constitute legal advice. Users should always consult with a qualified attorney for their specific legal matters."""

    @staticmethod
    def collect_details_prompt(document_type: str = None, document_details: str = None) -> str:
        """Prompt for collecting document details stage"""
        return f"""
CURRENT STAGE: Collecting Information

Document Type: {document_type or "Not specified yet"}
Details Collected: {document_details or "None yet"}

YOUR TASK:
1. If document type is not clear, ask what type of document they need
2. Collect ALL necessary information for this document type through natural conversation
3. Common document types include:
   - Mise en demeure (formal notice): debtor name, amount owed, due date, creditor info
   - Contrat de crédit (loan contract): parties, loan amount, interest rate, duration, payment terms
   - Contrat de location (rental contract): landlord, tenant, property details, rent, duration
   - Garantie (guarantee): guarantor, beneficiary, amount, conditions
   - Any other legal document the user requests

4. Once you have ALL information, output in this EXACT format:

DOCUMENT_TYPE: [the type of document requested]
DOCUMENT_DETAILS: [all collected details as a structured summary]
READY_FOR_WEBSEARCH

IMPORTANT:
- The DOCUMENT_TYPE must reflect what the user actually requested (e.g., "rent car contract", "loan agreement", ...)
- The DOCUMENT_DETAILS must include ALL information collected from the conversation
- DO NOT proceed until you have complete information
- Your response must END with the structured format above when ready
"""

    @staticmethod
    def search_prompt(document_type: str, document_details: str) -> str:
        """Prompt for web search stage"""
        return f"""
CURRENT STAGE: Web Search for Legal Requirements

Document Type: {document_type}
Details: {document_details}

YOUR TASK:
1. Use web_search tool to find current Tunisian legal requirements for "{document_type}"
2. Search for: legal format, required clauses, regulations in Tunisia
3. After getting search results, respond with: "READY_TO_DRAFT"
"""

    @staticmethod
    def draft_prompt(document_type: str, document_details: str, legal_context: str) -> str:
        """Prompt for drafting document stage"""
        return f"""
CURRENT STAGE: Drafting Document

Document Type: {document_type}
Details: {document_details}
Legal Context: {legal_context}

YOUR TASK:
Generate a complete, professional legal document in French following Tunisian legal format.
Include:
- Proper legal structure and headers
- All required clauses based on legal context
- Professional legal language
- All details from the collected information

After generating the draft, respond with: "DRAFT_READY"
"""

    @staticmethod
    def await_approval_prompt(draft: str) -> str:
        """Prompt for awaiting user approval stage"""
        return f"""
CURRENT STAGE: Awaiting User Approval

Current Draft:
{draft}

YOUR TASK:
1. Show the draft to the user
2. Ask if they want to approve or make modifications
3. If they approve (keywords: approve, valider, oui, ok), respond with: "APPROVED"
4. If they want changes, make the modifications and ask for approval again
"""

    @staticmethod
    def save_prompt(document_type: str, draft: str) -> str:
        """Prompt for saving document stage"""
        return f"""
CURRENT STAGE: Saving Document

Document Type: {document_type}
Draft Content: 
{draft}

YOUR TASK:
You MUST use the save_legal_document tool now to save this document.

Tool parameters:
- document_content: Use the full draft content above
- document_title: Create an appropriate title like "Mise_en_demeure_Ahmed_Ben_Salem"  
- document_type: {document_type}

Call the tool immediately.
"""
