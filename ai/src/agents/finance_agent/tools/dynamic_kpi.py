# ai/src/agents/finance_agent/tools/dynamic_kpi.py
"""
Dynamic KPI calculation tool that can handle custom financial metrics
by generating and executing SQL queries based on natural language descriptions.
"""
import json
import numpy as np
import pandas as pd
from datetime import datetime
from typing import Dict, Any, Union
from pydantic import BaseModel, Field
from langchain_core.tools import StructuredTool

from ..utils.logger import log
from ..db.db_utils import execute_custom_query, get_table_schema
from ..services.llm_service import LLMService


class CustomKPIInput(BaseModel):
    """Input schema for calculating custom financial KPIs."""
    
    kpi_description: str = Field(
        description="Natural language description of the KPI to calculate. "
                    "Examples: 'average transaction value per customer', "
                    "'month-over-month revenue growth', 'top 3 vendors by spend', "
                    "'cash flow ratio', 'burn rate', etc."
    )
    
    file_id: int = Field(
        description="The ID of the financial file containing the data to analyze"
    )
    
    additional_context: str = Field(
        default="",
        description="Optional additional context or constraints for the calculation. "
                    "Examples: 'for Q4 2024', 'exclude refunds', 'only for category X'"
    )


def convert_to_serializable(obj):
    """
    Convert NumPy/Pandas types to native Python types for JSON serialization.
    
    Args:
        obj: Any object that might contain NumPy/Pandas types
        
    Returns:
        JSON-serializable version of the object
    """
    if isinstance(obj, (np.integer, np.int64, np.int32)):
        return int(obj)
    elif isinstance(obj, (np.floating, np.float64, np.float32)):
        return float(obj)
    elif isinstance(obj, np.ndarray):
        return obj.tolist()
    elif isinstance(obj, (pd.Timestamp, pd.DatetimeTZDtype)):
        return obj.isoformat() if hasattr(obj, 'isoformat') else str(obj)
    elif isinstance(obj, dict):
        return {key: convert_to_serializable(value) for key, value in obj.items()}
    elif isinstance(obj, (list, tuple)):
        return [convert_to_serializable(item) for item in obj]
    elif pd.isna(obj):
        return None
    else:
        return obj


def calculate_custom_kpi_func(
    kpi_description: str,
    file_id: int,
    additional_context: str = ""
) -> str:
    """
    Calculate any custom financial KPI based on natural language description.
    
    This function:
    1. Checks cache for previously generated SQL (saves tokens!)
    2. Gets the database schema for the financial records table
    3. Uses LLM to generate a safe SQL query (if not cached)
    4. Validates and executes the query
    5. Returns the result with metadata
    
    Args:
        kpi_description: Natural language description of what to calculate
        file_id: ID of the financial file to query
        additional_context: Optional additional filtering or context
    
    Returns:
        JSON string with KPI result, SQL query used, and metadata
    """
    log.info(f"Custom KPI requested: '{kpi_description}' for file_id={file_id}")
    
    try:
        from ..services.token_optimizer import get_query_cache, get_token_tracker
        
        cache = get_query_cache()
        tracker = get_token_tracker()
        
        # Check cache first (saves ~600 tokens per hit!)
        cache_key = f"{kpi_description}_{additional_context}"
        sql_query = cache.get(cache_key, file_id)
        
        if sql_query:
            log.info("✅ Using cached SQL query (0 tokens used)")
            tracker.log_usage(
                operation="custom_kpi_cached",
                input_tokens=0,
                output_tokens=0,
                cached=True,
                kpi_type="custom"
            )
        else:
            # Get table schema to understand available columns
            schema_info = get_table_schema()
            log.info(f"Retrieved schema: {schema_info}")
            
            # Initialize LLM service
            llm_service = LLMService()
            
            # Generate SQL query using LLM (with optimization)
            from ..services.sql_generator import generate_safe_sql_query
            sql_query = generate_safe_sql_query(
                kpi_description=kpi_description,
                schema_info=schema_info,
                file_id=file_id,
                additional_context=additional_context,
                llm_service=llm_service
            )
            
            # Cache for future use
            cache.set(cache_key, file_id, sql_query)
            
            log.info(f"Generated SQL query: {sql_query}")
        
        # Execute the query
        result = execute_custom_query(sql_query, file_id)
        
        # Convert NumPy/Pandas types to native Python types for JSON serialization
        serializable_result = convert_to_serializable(result)
        
        # Format response
        response = {
            "success": True,
            "kpi_name": kpi_description,
            "result": serializable_result,
            "sql_query": sql_query,
            "file_id": file_id,
            "timestamp": datetime.utcnow().isoformat(),
            "additional_context": additional_context
        }
        
        log.info(f"Custom KPI calculated successfully: {kpi_description}")
        return json.dumps(response, indent=2, default=str)
        
    except Exception as e:
        log.error(f"Error calculating custom KPI: {str(e)}", exc_info=True)
        error_response = {
            "success": False,
            "error": str(e),
            "kpi_name": kpi_description,
            "file_id": file_id,
            "timestamp": datetime.utcnow().isoformat()
        }
        return json.dumps(error_response, indent=2)


# Create the LangChain tool
calculate_custom_kpi_tool = StructuredTool(
    name="calculate_custom_kpi",
    description=(
        "Calculate ANY custom financial KPI or metric based on natural language description. "
        "Use this tool when the user asks for KPIs that are NOT in the standard list: "
        "- Customer acquisition cost, lifetime value, churn rate "
        "- Inventory turnover, days sales outstanding "
        "- Burn rate, runway, cash conversion cycle "
        "- Custom ratios, growth rates, or comparisons "
        "- Any metric requiring specific filtering or complex aggregation. "
        "This tool can dynamically generate and execute SQL queries to calculate the requested metric. "
        "IMPORTANT: Only use this for KPIs NOT available in calculate_financial_kpis tool."
    ),
    func=calculate_custom_kpi_func,
    args_schema=CustomKPIInput
)
