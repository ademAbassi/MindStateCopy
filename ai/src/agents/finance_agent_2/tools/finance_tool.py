# ai/src/agents/finance_agent2/tools/finance_tool.py
"""
Finance analysis tool for processing financial data.
Provides tools for the LLM agent to analyze uploaded CSV/XLSX files.
"""
import json
from typing import Optional, Dict, Any
from langchain_core.tools import tool
import pandas as pd

from contextvars import ContextVar
from ..utils.logger import log


# Context storage for current conversation's data
_tool_context: Dict[str, Any] = {}
_current_conversation_id: ContextVar[Optional[str]] = ContextVar("_current_conversation_id", default=None)


def set_finance_context(conversation_id: str, df: pd.DataFrame, file_info: Dict[str, Any]) -> None:
    """
    Set financial data context for the current conversation.
    
    Args:
        conversation_id: The conversation ID
        df: pandas DataFrame with the loaded data
        file_info: Metadata about the file
    """
    _tool_context[conversation_id] = {
        "dataframe": df,
        "file_info": file_info
    }
    log.info(f"[FINANCE_TOOL] Context set for conversation: {conversation_id}, rows: {len(df)}")


def get_finance_context(conversation_id: str) -> Optional[Dict[str, Any]]:
    """Get financial data context for the current conversation."""
    return _tool_context.get(conversation_id)


def get_dataframe(conversation_id: str) -> Optional[pd.DataFrame]:
    """Get the DataFrame for a conversation."""
    ctx = _tool_context.get(conversation_id)
    if ctx:
        return ctx.get("dataframe")
    return None


def clear_finance_context(conversation_id: str) -> None:
    """Clear financial data context for a conversation."""
    if conversation_id in _tool_context:
        del _tool_context[conversation_id]
        log.info(f"[FINANCE_TOOL] Context cleared for conversation: {conversation_id}")


def set_current_conversation(conversation_id: str) -> None:
    """Set the current conversation ID for tool execution."""
    _current_conversation_id.set(conversation_id)


def get_current_conversation() -> Optional[str]:
    """Get the current conversation ID."""
    return _current_conversation_id.get()


def set_tool_context(conversation_id: str):
    """Set the current context for tool access. Mimicking bank agent pattern."""
    set_current_conversation(conversation_id)


def clear_tool_context():
    """Clear tool context after agent execution."""
    _current_conversation_id.set(None)


@tool
def get_data_overview() -> str:
    """
    Get a comprehensive overview of the uploaded data file.
    
    Use this tool FIRST when the user uploads a file or asks about the data.
    It provides:
    - Total rows and columns
    - Column names and their data types
    - Sample data (first 5 rows)
    - Basic statistics for numeric columns
    - Value distributions for categorical columns
    
    Returns:
        A detailed description of the data structure and contents.
    """
    from ..services.file_service import file_service
    
    conversation_id = get_current_conversation()
    if not conversation_id:
        return "Error: No active conversation context."
    
    df = get_dataframe(conversation_id)
    if df is None:
        return "I don't have a CSV or Excel file to analyze. However, if you've uploaded a PDF to the Knowledge Base, you can ask me questions about it, and I'll use the 'search_finance_docs' tool to find the answer!"
    
    log.info(f"[FINANCE_TOOL] Getting data overview for conversation: {conversation_id}")
    
    try:
        description = file_service.generate_description(df)
        return description
    except Exception as e:
        log.error(f"[FINANCE_TOOL] Failed to generate overview: {e}")
        return f"Error generating data overview: {str(e)}"


@tool
def analyze_columns(column_names: str) -> str:
    """
    Analyze specific columns in the uploaded data.
    
    Args:
        column_names: Comma-separated list of column names to analyze.
                     Use "all" to analyze all columns, or "numeric" for numeric columns only.
    
    Returns:
        Detailed statistics and analysis for the specified columns.
    """
    from ..services.file_service import file_service
    
    conversation_id = get_current_conversation()
    if not conversation_id:
        return "Error: No active conversation context."
    
    df = get_dataframe(conversation_id)
    if df is None:
        return "No data file has been uploaded yet. Please upload a CSV or Excel file first."
    
    log.info(f"[FINANCE_TOOL] Analyzing columns: {column_names}")
    
    try:
        # Parse column names
        if column_names.lower() == "all":
            cols_to_analyze = df.columns.tolist()
        elif column_names.lower() == "numeric":
            cols_to_analyze = df.select_dtypes(include=['number']).columns.tolist()
        else:
            cols_to_analyze = [c.strip() for c in column_names.split(",")]
        
        # Validate columns exist
        valid_cols = [c for c in cols_to_analyze if c in df.columns]
        invalid_cols = [c for c in cols_to_analyze if c not in df.columns]
        
        if not valid_cols:
            available = ", ".join(df.columns.tolist())
            return f"None of the specified columns were found. Available columns: {available}"
        
        results = []
        if invalid_cols:
            results.append(f"⚠️ Columns not found: {', '.join(invalid_cols)}")
            results.append("")
        
        for col in valid_cols:
            series = df[col]
            results.append(f"**Column: {col}**")
            results.append(f"- Type: {series.dtype}")
            results.append(f"- Non-null values: {series.notna().sum():,}")
            results.append(f"- Null values: {series.isna().sum():,}")
            results.append(f"- Unique values: {series.nunique():,}")
            
            if pd.api.types.is_numeric_dtype(series):
                results.append(f"- Min: {series.min():,.2f}")
                results.append(f"- Max: {series.max():,.2f}")
                results.append(f"- Mean: {series.mean():,.2f}")
                results.append(f"- Median: {series.median():,.2f}")
                results.append(f"- Sum: {series.sum():,.2f}")
                results.append(f"- Std Dev: {series.std():,.2f}")
            else:
                top_values = series.value_counts().head(5)
                results.append(f"- Top values:")
                for val, count in top_values.items():
                    pct = count / len(series) * 100
                    results.append(f"  - {val}: {count:,} ({pct:.1f}%)")
            
            results.append("")
        
        return "\n".join(results)
        
    except Exception as e:
        log.error(f"[FINANCE_TOOL] Column analysis failed: {e}")
        return f"Error analyzing columns: {str(e)}"


@tool
def calculate_statistics(operation: str, column_name: str = None) -> str:
    """
    Calculate statistics on the uploaded data.
    
    Args:
        operation: The statistical operation to perform.
                  Options: "sum", "mean", "median", "min", "max", "count", "std", "var"
        column_name: The column to calculate on. Use "all" for all numeric columns.
                    If not specified, calculates for all numeric columns.
    
    Returns:
        The calculated statistic(s).
    """
    conversation_id = get_current_conversation()
    if not conversation_id:
        return "Error: No active conversation context."
    
    df = get_dataframe(conversation_id)
    if df is None:
        return "No data file has been uploaded yet."
    
    log.info(f"[FINANCE_TOOL] Calculating {operation} for column: {column_name}")
    
    try:
        # Get columns to analyze
        if column_name and column_name.lower() != "all":
            if column_name not in df.columns:
                return f"Column '{column_name}' not found. Available: {', '.join(df.columns)}"
            if not pd.api.types.is_numeric_dtype(df[column_name]):
                return f"Column '{column_name}' is not numeric. Cannot calculate {operation}."
            cols = [column_name]
        else:
            cols = df.select_dtypes(include=['number']).columns.tolist()
            if not cols:
                return "No numeric columns found in the data."
        
        results = [f"**{operation.upper()} Results:**", ""]
        
        for col in cols:
            series = df[col].dropna()
            
            if operation.lower() == "sum":
                value = series.sum()
            elif operation.lower() in ["mean", "average", "avg"]:
                value = series.mean()
            elif operation.lower() == "median":
                value = series.median()
            elif operation.lower() == "min":
                value = series.min()
            elif operation.lower() == "max":
                value = series.max()
            elif operation.lower() == "count":
                value = len(series)
            elif operation.lower() in ["std", "stdev"]:
                value = series.std()
            elif operation.lower() in ["var", "variance"]:
                value = series.var()
            else:
                return f"Unknown operation: {operation}. Use: sum, mean, median, min, max, count, std, var"
            
            if isinstance(value, float):
                results.append(f"- {col}: {value:,.2f}")
            else:
                results.append(f"- {col}: {value:,}")
        
        return "\n".join(results)
        
    except Exception as e:
        log.error(f"[FINANCE_TOOL] Statistics calculation failed: {e}")
        return f"Error calculating statistics: {str(e)}"


@tool
def group_and_aggregate(
    group_by_column: str,
    value_column: str,
    aggregation: str = "sum"
) -> str:
    """
    Group data by a categorical column and aggregate numeric values.
    
    Args:
        group_by_column: The column to group by (usually categorical)
        value_column: The numeric column to aggregate
        aggregation: The aggregation function: "sum", "mean", "count", "min", "max"
    
    Returns:
        Grouped and aggregated results.
    """
    conversation_id = get_current_conversation()
    if not conversation_id:
        return "Error: No active conversation context."
    
    df = get_dataframe(conversation_id)
    if df is None:
        return "No data file has been uploaded yet."
    
    log.info(f"[FINANCE_TOOL] Grouping by {group_by_column}, aggregating {value_column} with {aggregation}")
    
    try:
        # Validate columns
        if group_by_column not in df.columns:
            return f"Group column '{group_by_column}' not found. Available: {', '.join(df.columns)}"
        if value_column not in df.columns:
            return f"Value column '{value_column}' not found. Available: {', '.join(df.columns)}"
        
        # Perform groupby
        agg_funcs = {
            "sum": "sum",
            "mean": "mean",
            "average": "mean",
            "count": "count",
            "min": "min",
            "max": "max"
        }
        
        agg_func = agg_funcs.get(aggregation.lower(), "sum")
        grouped = df.groupby(group_by_column)[value_column].agg(agg_func).sort_values(ascending=False)
        
        results = [
            f"**{value_column} by {group_by_column} ({aggregation.upper()}):**",
            ""
        ]
        
        for idx, value in grouped.head(20).items():
            if isinstance(value, float):
                results.append(f"- {idx}: {value:,.2f}")
            else:
                results.append(f"- {idx}: {value:,}")
        
        if len(grouped) > 20:
            results.append(f"... and {len(grouped) - 20} more groups")
        
        results.append("")
        results.append(f"**Total groups:** {len(grouped)}")
        
        return "\n".join(results)
        
    except Exception as e:
        log.error(f"[FINANCE_TOOL] Group and aggregate failed: {e}")
        return f"Error grouping data: {str(e)}"


@tool
def filter_data(condition: str) -> str:
    """
    Filter data based on a condition and return summary of filtered results.
    
    Args:
        condition: A filter condition in format "column operator value"
                  Examples: 
                  - "amount > 1000"
                  - "category == 'Sales'"
                  - "date >= '2024-01-01'"
    
    Returns:
        Summary of filtered data.
    """
    conversation_id = get_current_conversation()
    if not conversation_id:
        return "Error: No active conversation context."
    
    df = get_dataframe(conversation_id)
    if df is None:
        return "No data file has been uploaded yet."
    
    log.info(f"[FINANCE_TOOL] Filtering data: {condition}")
    
    try:
        # Parse the condition
        import re
        
        # Try to parse condition like "column > value"
        match = re.match(r'(\w+)\s*(==|!=|>=|<=|>|<)\s*(.+)', condition.strip())
        
        if not match:
            return f"Invalid condition format. Use: 'column operator value' (e.g., 'amount > 1000')"
        
        col, op, value = match.groups()
        value = value.strip().strip("'\"")
        
        if col not in df.columns:
            return f"Column '{col}' not found. Available: {', '.join(df.columns)}"
        
        # Convert value to appropriate type
        if pd.api.types.is_numeric_dtype(df[col]):
            try:
                value = float(value)
            except ValueError:
                pass
        
        # Apply filter
        if op == "==":
            mask = df[col] == value
        elif op == "!=":
            mask = df[col] != value
        elif op == ">":
            mask = df[col] > value
        elif op == ">=":
            mask = df[col] >= value
        elif op == "<":
            mask = df[col] < value
        elif op == "<=":
            mask = df[col] <= value
        else:
            return f"Unknown operator: {op}"
        
        filtered_df = df[mask]
        
        results = [
            f"**Filter: {condition}**",
            "",
            f"- Matching rows: {len(filtered_df):,} of {len(df):,} ({len(filtered_df)/len(df)*100:.1f}%)",
            ""
        ]
        
        # Show numeric summaries for filtered data
        numeric_cols = filtered_df.select_dtypes(include=['number']).columns.tolist()
        if numeric_cols:
            results.append("**Numeric columns summary (filtered):**")
            for num_col in numeric_cols[:5]:
                results.append(f"- {num_col}: Sum={filtered_df[num_col].sum():,.2f}, Mean={filtered_df[num_col].mean():,.2f}")
        
        # Show sample of filtered data
        if len(filtered_df) > 0:
            results.append("")
            results.append("**Sample rows:**")
            for idx, row in filtered_df.head(5).iterrows():
                row_str = ", ".join([f"{k}={v}" for k, v in row.items()][:5])
                results.append(f"- {row_str}...")
        
        return "\n".join(results)
        
    except Exception as e:
        log.error(f"[FINANCE_TOOL] Filter failed: {e}")
        return f"Error filtering data: {str(e)}"


@tool
def get_sample_data(n_rows: int = 5) -> str:
    """
    Get sample rows from the uploaded data.
    
    Args:
        n_rows: Number of sample rows to return (default: 5, max: 20)
    
    Returns:
        Sample data rows in a readable format.
    """
    conversation_id = get_current_conversation()
    if not conversation_id:
        return "Error: No active conversation context."
    
    df = get_dataframe(conversation_id)
    if df is None:
        return "No data file has been uploaded yet."
    
    n_rows = min(max(1, n_rows), 20)  # Clamp between 1 and 20
    
    log.info(f"[FINANCE_TOOL] Getting {n_rows} sample rows")
    
    try:
        sample = df.head(n_rows)
        
        results = [f"**Sample Data ({n_rows} rows):**", ""]
        results.append(f"Columns: {', '.join(df.columns.tolist())}")
        results.append("")
        
        for idx, row in sample.iterrows():
            results.append(f"**Row {idx + 1}:**")
            for col, val in row.items():
                if pd.isna(val):
                    val_str = "NULL"
                elif isinstance(val, float):
                    val_str = f"{val:,.2f}"
                else:
                    val_str = str(val)
                results.append(f"  - {col}: {val_str}")
            results.append("")
        
        return "\n".join(results)
        
    except Exception as e:
        log.error(f"[FINANCE_TOOL] Sample data failed: {e}")
        return f"Error getting sample data: {str(e)}"


# List of all tools to export
finance_tools = [
    get_data_overview,
    analyze_columns,
    calculate_statistics,
    group_and_aggregate,
    filter_data,
    get_sample_data
]

# For backwards compatibility
finance_analysis_tool = get_data_overview
