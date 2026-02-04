# ai/src/agents/finance_agent2/services/chat_service.py
"""
Chat service utilities for response building and formatting.
"""
from typing import Dict, Any, Optional

from ..api.schemas.finance_agent import ChatResponse
from ..utils.logger import log


def build_chat_response(
    conversation_id: str,
    response: str,
    file_received: bool = False,
    kpis: Optional[Dict[str, Any]] = None
) -> ChatResponse:
    """
    Build a standardized chat response.
    
    Args:
        conversation_id: The conversation ID
        response: The agent's response text
        file_received: Whether a file was uploaded
        kpis: Optional KPI data
        
    Returns:
        ChatResponse object
    """
    return ChatResponse(
        conversation_id=conversation_id,
        response=response,
        file_received=file_received,
        kpis=kpis
    )


def format_financial_response(
    text: str,
    include_summary: bool = True,
    summary_data: Optional[Dict[str, Any]] = None
) -> str:
    """
    Format a financial response with optional summary.
    
    Args:
        text: The base response text
        include_summary: Whether to include a summary section
        summary_data: Optional summary data to append
        
    Returns:
        Formatted response string
    """
    if not include_summary or not summary_data:
        return text
    
    # Append summary section
    summary_lines = [
        "",
        "---",
        "**Financial Summary:**"
    ]
    
    for key, value in summary_data.items():
        formatted_key = key.replace("_", " ").title()
        if isinstance(value, (int, float)):
            formatted_value = f"${value:,.2f}" if "amount" in key.lower() or "total" in key.lower() else f"{value:,}"
        else:
            formatted_value = str(value)
        summary_lines.append(f"- {formatted_key}: {formatted_value}")
    
    return text + "\n".join(summary_lines)
