"""
File Validator Service - Uses LLM to validate if uploaded file is finance-related
"""
import pandas as pd
from typing import Dict, Any, Tuple
from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate  # Fixed import
from ..utils.logger import log


def validate_finance_file(file_path: str, file_extension: str) -> Tuple[bool, str, Dict[str, Any]]:
    """
    Use LLM to determine if the uploaded file is finance-related based on column headers.
    
    Args:
        file_path: Path to the uploaded file
        file_extension: File extension (xlsx, csv, etc.)
        
    Returns:
        Tuple of (is_valid, message, column_info)
    """
    try:
        # Read file headers
        if file_extension in ['xlsx', 'xls']:
            excel_file = pd.ExcelFile(file_path)
            sheet_name = excel_file.sheet_names[0]
            df = pd.read_excel(file_path, sheet_name=sheet_name, nrows=5)  # Read only 5 rows for validation
            log.info(f"Reading Excel sheet: {sheet_name}")
        elif file_extension == 'csv':
            df = pd.read_csv(file_path, nrows=5)
        else:
            return False, f"Unsupported file type: {file_extension}", {}
        
        columns = list(df.columns)
        log.info(f"File columns: {columns}")
        
        # Get sample data (first row)
        sample_row = {}
        for col in columns:
            if not df[col].empty:
                sample_val = df[col].iloc[0]
                sample_row[col] = str(sample_val)[:50]  # Limit to 50 chars
        
        # Use LLM to validate
        llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
        
        prompt = ChatPromptTemplate.from_messages([
            ("system", """You are a financial data expert. Your job is to determine if an uploaded file contains financial data.

Analyze the column headers and sample data to determine if this is a finance-related file.

Financial files typically contain columns related to:
- Monetary values (Amount, Revenue, Sales, Cost, Profit, Price, Total, Balance, Debit, Credit)
- Dates/Time periods (Date, Transaction Date, Period, Month, Year, Quarter)
- Financial categories (Category, Account, Product, Customer, Vendor, Department)
- Quantities (Units, Quantity, Volume)
- Financial metrics (ROI, Margin, Discount, Tax, Interest)

Respond with a JSON object:
{{
  "is_finance_file": true/false,
  "confidence": 0.0-1.0,
  "reason": "Brief explanation",
  "detected_columns": {{
    "date_columns": ["column names"],
    "amount_columns": ["column names"],
    "category_columns": ["column names"]
  }}
}}

If NOT a finance file, set is_finance_file to false and explain what type of file it appears to be."""),
            ("user", """File columns: {columns}

Sample data (first row): {sample_data}

Is this a financial data file?""")
        ])
        
        chain = prompt | llm
        
        response = chain.invoke({
            "columns": ", ".join(columns),
            "sample_data": str(sample_row)
        })
        
        # Parse response
        import json
        response_text = response.content.strip()
        
        # Extract JSON from response (handle markdown code blocks)
        if "```json" in response_text:
            response_text = response_text.split("```json")[1].split("```")[0].strip()
        elif "```" in response_text:
            response_text = response_text.split("```")[1].split("```")[0].strip()
        
        result = json.loads(response_text)
        
        is_valid = result.get("is_finance_file", False)
        confidence = result.get("confidence", 0.0)
        reason = result.get("reason", "No reason provided")
        detected_cols = result.get("detected_columns", {})
        
        log.info(f"Finance file validation: valid={is_valid}, confidence={confidence}")
        log.info(f"Reason: {reason}")
        
        if is_valid and confidence >= 0.6:
            message = f"✅ Valid finance file detected. {reason}"
            return True, message, detected_cols
        else:
            message = f"❌ This doesn't appear to be a finance file. {reason}\n\nI can only help you with financial data files containing columns like: Date, Amount, Revenue, Sales, Expenses, etc."
            return False, message, {}
            
    except Exception as e:
        log.error(f"Error validating finance file: {str(e)}", exc_info=True)
        return False, f"Error validating file: {str(e)}", {}


def smart_column_mapping(detected_columns: Dict[str, Any], df: pd.DataFrame) -> Dict[str, str]:
    """
    Create smart column mapping based on LLM detection.
    
    Args:
        detected_columns: Detected columns from LLM validation
        df: DataFrame to map
        
    Returns:
        Dictionary mapping standard_name -> actual_column_name
    """
    mapping = {}
    
    # Map date columns
    date_cols = detected_columns.get("date_columns", [])
    if date_cols and date_cols[0] in df.columns:
        mapping["transaction_date"] = date_cols[0]
    
    # Map amount columns
    amount_cols = detected_columns.get("amount_columns", [])
    if amount_cols:
        # Find the first numeric column from detected amounts
        for col in amount_cols:
            if col in df.columns and pd.api.types.is_numeric_dtype(df[col]):
                mapping["amount"] = col
                break
    
    # Map category columns
    category_cols = detected_columns.get("category_columns", [])
    if category_cols and category_cols[0] in df.columns:
        mapping["category"] = category_cols[0]
    
    # Try to find description column (any text column not already mapped)
    for col in df.columns:
        if col not in mapping.values() and df[col].dtype == 'object':
            mapping["description"] = col
            break
    
    log.info(f"Smart column mapping: {mapping}")
    return mapping