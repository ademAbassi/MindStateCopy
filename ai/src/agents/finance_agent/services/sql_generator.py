# ai/src/agents/finance_agent/services/sql_generator.py
"""
SQL Query Generation Service with Safety Validation
Generates safe SQL queries from natural language using LLM.
"""
import re
import json
from typing import Dict, Any
from ..utils.logger import log


# Dangerous SQL keywords that should never appear in generated queries
FORBIDDEN_KEYWORDS = [
    'DROP', 'DELETE', 'TRUNCATE', 'ALTER', 'CREATE', 'INSERT', 
    'UPDATE', 'GRANT', 'REVOKE', 'EXEC', 'EXECUTE', '--', ';--',
    'UNION', 'INFORMATION_SCHEMA', 'pg_', 'sys.', 'xp_'
]


def validate_sql_safety(sql_query: str) -> tuple[bool, str]:
    """
    Validate that a SQL query is safe to execute.
    
    Args:
        sql_query: The SQL query to validate
        
    Returns:
        Tuple of (is_safe, error_message)
    """
    sql_upper = sql_query.upper()
    
    # Check for forbidden keywords
    for keyword in FORBIDDEN_KEYWORDS:
        if keyword in sql_upper:
            return False, f"Forbidden keyword detected: {keyword}"
    
    # Must be a SELECT query
    if not sql_upper.strip().startswith('SELECT'):
        return False, "Only SELECT queries are allowed"
    
    # Check for multiple statements (semicolon in middle)
    if ';' in sql_query[:-1]:  # Allow trailing semicolon
        return False, "Multiple SQL statements not allowed"
    
    # Check for comments
    if '--' in sql_query or '/*' in sql_query:
        return False, "SQL comments not allowed"
    
    return True, ""


def generate_safe_sql_query(
    kpi_description: str,
    schema_info: Dict[str, Any],
    file_id: int,
    additional_context: str = "",
    llm_service = None
) -> str:
    """
    Generate a safe SQL query to calculate a custom KPI.
    Uses optimized prompts to reduce token consumption.
    
    Args:
        kpi_description: Natural language description of the KPI
        schema_info: Database schema information
        file_id: The file ID to filter on
        additional_context: Additional filtering context
        llm_service: LLMService instance for API calls
        
    Returns:
        Safe SQL query string
        
    Raises:
        ValueError: If query generation fails or query is unsafe
    """
    log.info(f"Generating SQL for KPI: {kpi_description}")
    
    from ..services.token_optimizer import optimize_schema_description, create_minimal_sql_prompt, get_token_tracker
    
    tracker = get_token_tracker()
    
    # Create optimized prompt (saves ~400 tokens)
    schema_compact = optimize_schema_description(schema_info)
    prompt = create_minimal_sql_prompt(kpi_description, file_id, schema_compact)
    
    if additional_context:
        prompt += f"\nContext: {additional_context}"
    
    # Estimate input tokens (rough)
    input_tokens = len(prompt.split()) * 1.3  # Rough token estimate
    
    try:
        # Call LLM to generate query
        response = llm_service.call_llm(prompt, temperature=0.0)
        
        # Estimate output tokens
        output_tokens = len(response.split()) * 1.3
        
        # Log token usage
        tracker.log_usage(
            operation="sql_generation",
            input_tokens=int(input_tokens),
            output_tokens=int(output_tokens),
            cached=False,
            kpi_type="custom"
        )
        
        # Clean up response (remove markdown if present)
        sql_query = response.strip()
        if sql_query.startswith('```'):
            # Extract SQL from markdown code block
            sql_query = re.sub(r'^```(?:sql)?\n?', '', sql_query)
            sql_query = re.sub(r'\n?```$', '', sql_query)
        
        sql_query = sql_query.strip()
        
        log.info(f"Generated SQL query:\n{sql_query}")
        log.info(f"📊 Tokens used: ~{int(input_tokens + output_tokens)}")
        
        # Validate safety
        is_safe, error_msg = validate_sql_safety(sql_query)
        if not is_safe:
            raise ValueError(f"Unsafe SQL query generated: {error_msg}")
        
        # Verify it contains file_id filter
        if f"file_id = {file_id}" not in sql_query and f"file_id={file_id}" not in sql_query:
            raise ValueError("Generated query missing required file_id filter")
        
        return sql_query
        
    except Exception as e:
        log.error(f"Failed to generate SQL query: {str(e)}")
        raise ValueError(f"Could not generate safe SQL query: {str(e)}")


def explain_query_result(
    kpi_description: str,
    query_result: Any,
    sql_query: str,
    llm_service = None
) -> str:
    """
    Generate a natural language explanation of the query result.
    
    Args:
        kpi_description: Original KPI description
        query_result: The result from executing the query
        sql_query: The SQL query that was executed
        llm_service: LLMService instance
        
    Returns:
        Natural language explanation
    """
    prompt = f"""Explain this financial KPI result in clear, professional language.

**Requested KPI:** {kpi_description}

**SQL Query Used:**
{sql_query}

**Result:**
{json.dumps(query_result, indent=2, default=str)}

Provide a concise 1-2 sentence explanation of what this means for the business. 
Include the actual numbers and their significance. Be direct and professional.

Do not mention the SQL query or technical details, just explain the business meaning."""

    try:
        explanation = llm_service.call_llm(prompt, temperature=0.3)
        return explanation.strip()
    except Exception as e:
        log.warning(f"Could not generate explanation: {str(e)}")
        return f"The requested KPI '{kpi_description}' has been calculated successfully."
