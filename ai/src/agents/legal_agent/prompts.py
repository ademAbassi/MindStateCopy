"""
Legal Agent Prompt Templates
"""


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
    def document_analysis_prompt(document_content: str) -> str:
        """Prompt for analyzing a legal document"""
        return f"""Analyze the following legal document and provide:
1. Document type and purpose
2. Key parties involved
3. Main obligations and rights
4. Important dates and deadlines
5. Potential risks or concerns
6. Summary of key points

Document:
{document_content}

Provide a comprehensive analysis."""

    @staticmethod
    def contract_review_prompt(contract_content: str) -> str:
        """Prompt for reviewing a contract"""
        return f"""Review the following contract and identify:
1. Contract type and parties
2. Main terms and conditions
3. Payment terms and obligations
4. Termination clauses
5. Liability and indemnification provisions
6. Any unusual or concerning clauses
7. Missing standard provisions (if any)

Contract:
{contract_content}

Provide a detailed review."""

    @staticmethod
    def legal_query_prompt(query: str) -> str:
        """Prompt for answering legal queries"""
        return f"""Answer the following legal question clearly and accurately:

Question: {query}

Provide a comprehensive answer with relevant context and explanations."""
