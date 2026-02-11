# ai/src/agents/finance_agent2/services/file_service.py
"""
File service for reading and processing CSV/XLSX files.
Provides data extraction and analysis capabilities.
"""
import os
import json
import tempfile
from pathlib import Path
from typing import Dict, Any, List, Optional, Union
import pandas as pd
import numpy as np

from ..config import TEMP_DIR
from ..utils.logger import log


class FileService:
    """
    Service for processing financial files (CSV, XLSX).
    Provides methods to read, analyze, and extract insights from data.
    """
    
    def __init__(self):
        self.supported_extensions = ['.csv', '.xlsx', '.xls']
    
    def validate_file_upload(
        self, 
        file_path: Union[str, Path], 
        file_size: Optional[int] = None
    ) -> Dict[str, Any]:
        """
        Validate file before processing.
        
        Args:
            file_path: Path to the file
            file_size: File size in bytes (if known)
            
        Returns:
            Dictionary with validation results and warnings
            
        Raises:
            ValueError: If file is invalid
        """
        from ..config import (
            MAX_FILE_SIZE, 
            MAX_ROWS, 
            ALLOWED_EXTENSIONS,
            FILE_SIZE_SMALL,
            WARNING_THRESHOLD
        )
        
        file_path = Path(file_path)
        result = {
            "valid": True,
            "warnings": [],
            "size_category": "small",
            "message": "Processing..."
        }
        
        # Check file extension
        suffix = file_path.suffix.lower()
        if suffix not in ALLOWED_EXTENSIONS:
            raise ValueError(
                f"Unsupported file type: {suffix}. "
                f"Allowed types: {', '.join(ALLOWED_EXTENSIONS)}"
            )
        
        # Check file size
        if file_size is None and file_path.exists():
            file_size = file_path.stat().st_size
        
        if file_size:
            if file_size > MAX_FILE_SIZE:
                raise ValueError(
                    f"File too large ({file_size / 1024 / 1024:.1f} MB). "
                    f"Maximum size: {MAX_FILE_SIZE / 1024 / 1024:.0f} MB. "
                    f"Please reduce file size or contact support for enterprise options."
                )
            
            # Categorize file size for user feedback
            if file_size > FILE_SIZE_SMALL:
                result["size_category"] = "large"
                result["message"] = "⚠️ Large file detected, this may take a moment..."
                result["warnings"].append(
                    f"File size: {file_size / 1024 / 1024:.1f} MB. Processing may take longer."
                )
        
        log.info(
            f"[FILE_SERVICE] File validation passed: {file_path.name}, "
            f"size: {file_size / 1024 / 1024:.1f} MB" if file_size else "size unknown"
        )
        
        return result
    
    def validate_dataframe(self, df: pd.DataFrame) -> Dict[str, Any]:
        """
        Validate DataFrame after loading.
        
        Args:
            df: pandas DataFrame
            
        Returns:
            Dictionary with validation results and warnings
            
        Raises:
            ValueError: If DataFrame exceeds limits
        """
        from ..config import MAX_ROWS, WARNING_THRESHOLD
        
        result = {
            "valid": True,
            "warnings": [],
            "row_count": len(df),
            "should_sample": False
        }
        
        # Check row count
        if len(df) > MAX_ROWS:
            raise ValueError(
                f"Too many rows ({len(df):,}). "
                f"Maximum allowed: {MAX_ROWS:,} rows. "
                f"Please filter or sample your data before uploading."
            )
        
        # Warning for large datasets
        if len(df) > WARNING_THRESHOLD:
            result["warnings"].append(
                f"⚠️ Large dataset detected ({len(df):,} rows). "
                f"Consider sampling for faster analysis."
            )
            result["should_sample"] = True
        
        # Check for empty DataFrame
        if len(df) == 0:
            raise ValueError("File is empty. Please upload a file with data.")
        
        # Check for columns
        if len(df.columns) == 0:
            raise ValueError("No columns found in file.")
        
        log.info(
            f"[FILE_SERVICE] DataFrame validation passed: "
            f"{len(df):,} rows, {len(df.columns)} columns"
        )
        
        return result
    
    
    def read_file(
        self, 
        file_path: str | Path, 
        sheet_name: str = "Sheet1"
    ) -> pd.DataFrame:
        """
        Read a CSV or Excel file into a DataFrame.
        
        Args:
            file_path: Path to the file
            sheet_name: Sheet name for Excel files
            
        Returns:
            pandas DataFrame
        """
        file_path = Path(file_path)
        
        if not file_path.exists():
            raise FileNotFoundError(f"File not found: {file_path}")
        
        suffix = file_path.suffix.lower()
        
        if suffix not in self.supported_extensions:
            raise ValueError(f"Unsupported file type: {suffix}. Supported: {self.supported_extensions}")
        
        log.info(f"[FILE_SERVICE] Reading file: {file_path.name}")
        
        # Try Excel first
        if suffix in ['.xlsx', '.xls']:
            try:
                xl = pd.ExcelFile(file_path, engine="openpyxl")
                
                # Use first sheet if specified sheet not found
                target_sheet = sheet_name
                if sheet_name not in xl.sheet_names:
                    target_sheet = xl.sheet_names[0]
                    log.warning(f"Sheet '{sheet_name}' not found. Using: '{target_sheet}'")
                
                df = pd.read_excel(file_path, sheet_name=target_sheet, engine="openpyxl")
                log.info(f"[FILE_SERVICE] Read Excel file: {len(df)} rows, {len(df.columns)} columns")
                return df
            except Exception as e:
                log.warning(f"Failed to read as Excel: {e}. Trying CSV...")
        
        # CSV with auto-detection of separator
        try:
            # Try auto-detection first
            df = pd.read_csv(file_path, sep=None, engine='python')
            if len(df.columns) > 1:
                log.info(f"[FILE_SERVICE] Read CSV (auto): {len(df)} rows, {len(df.columns)} columns")
                return df
        except Exception:
            pass
        
        # Try explicit separators
        for sep in [',', ';', '\t']:
            try:
                df = pd.read_csv(file_path, sep=sep)
                if len(df.columns) > 1:
                    log.info(f"[FILE_SERVICE] Read CSV (sep='{sep}'): {len(df)} rows, {len(df.columns)} columns")
                    return df
            except Exception:
                continue
        
        # Last resort
        df = pd.read_csv(file_path)
        log.info(f"[FILE_SERVICE] Read CSV (default): {len(df)} rows, {len(df.columns)} columns")
        return df
    
    def get_file_overview(self, df: pd.DataFrame) -> Dict[str, Any]:
        """
        Get a general overview of the DataFrame.
        
        Args:
            df: pandas DataFrame
            
        Returns:
            Dictionary with file overview
        """
        # Basic info
        overview = {
            "total_rows": len(df),
            "total_columns": len(df.columns),
            "columns": list(df.columns),
            "column_types": {},
            "column_descriptions": [],
            "missing_values": {},
            "sample_data": [],
            "numeric_summary": {},
            "categorical_summary": {}
        }
        
        # Column types and descriptions
        for col in df.columns:
            dtype = str(df[col].dtype)
            overview["column_types"][col] = dtype
            
            # Count missing values
            missing = df[col].isna().sum()
            if missing > 0:
                overview["missing_values"][col] = int(missing)
            
            # Generate column description
            desc = self._describe_column(df, col)
            overview["column_descriptions"].append(desc)
        
        # Sample data (first 5 rows)
        sample_df = df.head(5).copy()
        overview["sample_data"] = self._convert_to_native_types(sample_df.to_dict("records"))
        
        # Numeric columns summary
        numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
        if numeric_cols:
            numeric_stats = df[numeric_cols].describe().to_dict()
            overview["numeric_summary"] = self._convert_to_native_types(numeric_stats)
        
        # Categorical columns summary (top values)
        categorical_cols = df.select_dtypes(include=['object', 'category']).columns.tolist()
        for col in categorical_cols[:5]:  # Limit to first 5 categorical columns
            value_counts = df[col].value_counts().head(10).to_dict()
            overview["categorical_summary"][col] = self._convert_to_native_types(value_counts)
        
        return overview
    
    def _describe_column(self, df: pd.DataFrame, col: str) -> Dict[str, Any]:
        """Generate a description for a single column."""
        series = df[col]
        dtype = str(series.dtype)
        
        desc = {
            "name": col,
            "type": dtype,
            "non_null_count": int(series.notna().sum()),
            "null_count": int(series.isna().sum()),
            "unique_count": int(series.nunique())
        }
        
        # Add type-specific info
        if pd.api.types.is_numeric_dtype(series):
            desc["min"] = self._to_native(series.min())
            desc["max"] = self._to_native(series.max())
            desc["mean"] = self._to_native(series.mean())
            desc["median"] = self._to_native(series.median())
        elif pd.api.types.is_datetime64_any_dtype(series):
            desc["min_date"] = str(series.min())
            desc["max_date"] = str(series.max())
        else:
            # Categorical/text
            top_values = series.value_counts().head(5).index.tolist()
            desc["top_values"] = [str(v) for v in top_values]
        
        return desc
    
    def analyze_data(
        self, 
        df: pd.DataFrame, 
        query: str,
        analysis_type: str = "auto"
    ) -> Dict[str, Any]:
        """
        Analyze data based on the query type.
        
        Args:
            df: pandas DataFrame
            query: User's analysis query
            analysis_type: Type of analysis (auto, summary, trends, categories, etc.)
            
        Returns:
            Analysis results
        """
        log.info(f"[FILE_SERVICE] Analyzing data, type: {analysis_type}")
        
        results = {
            "analysis_type": analysis_type,
            "query": query,
            "results": {}
        }
        
        if analysis_type == "auto" or analysis_type == "summary":
            results["results"]["overview"] = self.get_file_overview(df)
        
        if analysis_type in ["auto", "numeric"]:
            results["results"]["numeric_analysis"] = self._analyze_numeric_columns(df)
        
        if analysis_type in ["auto", "categorical"]:
            results["results"]["categorical_analysis"] = self._analyze_categorical_columns(df)
        
        if analysis_type in ["auto", "correlations"]:
            results["results"]["correlations"] = self._analyze_correlations(df)
        
        if analysis_type in ["trends", "time_series"]:
            results["results"]["time_analysis"] = self._analyze_time_series(df)
        
        return results
    
    def _analyze_numeric_columns(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Analyze numeric columns in the DataFrame."""
        numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
        
        if not numeric_cols:
            return {"message": "No numeric columns found"}
        
        analysis = {
            "columns": numeric_cols,
            "statistics": {},
            "totals": {}
        }
        
        for col in numeric_cols:
            series = df[col].dropna()
            if len(series) == 0:
                continue
                
            analysis["statistics"][col] = {
                "count": int(len(series)),
                "sum": self._to_native(series.sum()),
                "mean": self._to_native(series.mean()),
                "median": self._to_native(series.median()),
                "std": self._to_native(series.std()),
                "min": self._to_native(series.min()),
                "max": self._to_native(series.max()),
                "q25": self._to_native(series.quantile(0.25)),
                "q75": self._to_native(series.quantile(0.75))
            }
            
            analysis["totals"][col] = self._to_native(series.sum())
        
        return analysis
    
    def _analyze_categorical_columns(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Analyze categorical columns in the DataFrame."""
        cat_cols = df.select_dtypes(include=['object', 'category']).columns.tolist()
        
        if not cat_cols:
            return {"message": "No categorical columns found"}
        
        analysis = {
            "columns": cat_cols,
            "distributions": {}
        }
        
        for col in cat_cols[:10]:  # Limit to first 10
            value_counts = df[col].value_counts()
            total = len(df[col].dropna())
            
            analysis["distributions"][col] = {
                "unique_values": int(df[col].nunique()),
                "top_values": [
                    {
                        "value": str(val),
                        "count": int(count),
                        "percentage": round(count / total * 100, 2) if total > 0 else 0
                    }
                    for val, count in value_counts.head(10).items()
                ]
            }
        
        return analysis
    
    def _analyze_correlations(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Analyze correlations between numeric columns."""
        numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
        
        if len(numeric_cols) < 2:
            return {"message": "Need at least 2 numeric columns for correlation analysis"}
        
        # Compute correlation matrix
        corr_matrix = df[numeric_cols].corr()
        
        # Find strong correlations (> 0.5 or < -0.5)
        strong_correlations = []
        for i, col1 in enumerate(numeric_cols):
            for j, col2 in enumerate(numeric_cols):
                if i < j:  # Upper triangle only
                    corr = corr_matrix.loc[col1, col2]
                    if not pd.isna(corr) and abs(corr) > 0.5:
                        strong_correlations.append({
                            "column1": col1,
                            "column2": col2,
                            "correlation": round(float(corr), 3)
                        })
        
        return {
            "correlation_matrix": self._convert_to_native_types(corr_matrix.to_dict()),
            "strong_correlations": strong_correlations
        }
    
    def _analyze_time_series(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Analyze time series patterns if date columns exist."""
        # Try to find date columns
        date_cols = []
        for col in df.columns:
            if pd.api.types.is_datetime64_any_dtype(df[col]):
                date_cols.append(col)
            elif any(kw in col.lower() for kw in ['date', 'time', 'datetime', 'timestamp']):
                try:
                    df[col] = pd.to_datetime(df[col], errors='coerce')
                    if df[col].notna().sum() > 0:
                        date_cols.append(col)
                except Exception:
                    pass
        
        if not date_cols:
            return {"message": "No date/time columns found for time series analysis"}
        
        date_col = date_cols[0]
        numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
        
        if not numeric_cols:
            return {"message": "No numeric columns found for time series analysis"}
        
        analysis = {
            "date_column": date_col,
            "date_range": {
                "min": str(df[date_col].min()),
                "max": str(df[date_col].max())
            },
            "aggregations": {}
        }
        
        # Try monthly aggregation
        try:
            df_copy = df.copy()
            df_copy[date_col] = pd.to_datetime(df_copy[date_col], errors='coerce')
            df_copy = df_copy.dropna(subset=[date_col])
            
            if len(df_copy) > 0:
                monthly = df_copy.set_index(date_col).resample('M')[numeric_cols[:3]].sum()
                analysis["aggregations"]["monthly"] = self._convert_to_native_types(
                    monthly.reset_index().to_dict("records")[-12:]  # Last 12 months
                )
        except Exception as e:
            log.warning(f"Monthly aggregation failed: {e}")
        
        return analysis
    
    def query_data(
        self, 
        df: pd.DataFrame, 
        query: str
    ) -> Dict[str, Any]:
        """
        Execute a natural language query on the data.
        Returns relevant statistics and data based on the query.
        
        Args:
            df: pandas DataFrame
            query: Natural language query
            
        Returns:
            Query results
        """
        query_lower = query.lower()
        results = {"query": query, "results": {}}
        
        # Detect query intent and respond appropriately
        if any(kw in query_lower for kw in ['total', 'sum', 'add up']):
            results["results"]["totals"] = self._calculate_totals(df)
        
        if any(kw in query_lower for kw in ['average', 'mean', 'avg']):
            results["results"]["averages"] = self._calculate_averages(df)
        
        if any(kw in query_lower for kw in ['count', 'how many', 'number of']):
            results["results"]["counts"] = self._calculate_counts(df)
        
        if any(kw in query_lower for kw in ['max', 'maximum', 'highest', 'largest', 'top']):
            results["results"]["maximums"] = self._calculate_max(df)
        
        if any(kw in query_lower for kw in ['min', 'minimum', 'lowest', 'smallest', 'bottom']):
            results["results"]["minimums"] = self._calculate_min(df)
        
        if any(kw in query_lower for kw in ['group', 'by category', 'breakdown', 'per']):
            results["results"]["grouped"] = self._group_by_category(df)
        
        # If no specific intent detected, return overview
        if not results["results"]:
            results["results"]["overview"] = self.get_file_overview(df)
        
        return results
    
    def _calculate_totals(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Calculate totals for numeric columns."""
        numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
        return {col: self._to_native(df[col].sum()) for col in numeric_cols}
    
    def _calculate_averages(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Calculate averages for numeric columns."""
        numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
        return {col: self._to_native(df[col].mean()) for col in numeric_cols}
    
    def _calculate_counts(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Calculate counts."""
        return {
            "total_rows": len(df),
            "columns": {col: int(df[col].notna().sum()) for col in df.columns}
        }
    
    def _calculate_max(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Calculate max values for numeric columns."""
        numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
        return {col: self._to_native(df[col].max()) for col in numeric_cols}
    
    def _calculate_min(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Calculate min values for numeric columns."""
        numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
        return {col: self._to_native(df[col].min()) for col in numeric_cols}
    
    def _group_by_category(self, df: pd.DataFrame) -> Dict[str, Any]:
        """Group numeric columns by categorical columns."""
        cat_cols = df.select_dtypes(include=['object', 'category']).columns.tolist()
        numeric_cols = df.select_dtypes(include=['number']).columns.tolist()
        
        if not cat_cols or not numeric_cols:
            return {"message": "Need both categorical and numeric columns for grouping"}
        
        results = {}
        for cat_col in cat_cols[:3]:  # Limit to first 3 categorical columns
            try:
                grouped = df.groupby(cat_col)[numeric_cols[:3]].sum()
                results[cat_col] = self._convert_to_native_types(grouped.to_dict())
            except Exception:
                continue
        
        return results
    
    def generate_description(self, df: pd.DataFrame) -> str:
        """
        Generate a natural language description of the DataFrame.
        
        Args:
            df: pandas DataFrame
            
        Returns:
            Human-readable description
        """
        overview = self.get_file_overview(df)
        
        description_parts = [
            f"📊 **Dataset Overview**",
            f"",
            f"This dataset contains **{overview['total_rows']:,} rows** and **{overview['total_columns']} columns**.",
            f"",
            f"**Columns:**"
        ]
        
        # Describe each column
        for col_desc in overview["column_descriptions"]:
            col_name = col_desc["name"]
            col_type = col_desc["type"]
            non_null = col_desc["non_null_count"]
            unique = col_desc["unique_count"]
            
            if "mean" in col_desc:
                # Numeric column
                description_parts.append(
                    f"- **{col_name}** (numeric): "
                    f"Range [{col_desc['min']:,.2f} - {col_desc['max']:,.2f}], "
                    f"Mean: {col_desc['mean']:,.2f}, "
                    f"{non_null:,} values"
                )
            elif "top_values" in col_desc:
                # Categorical column
                top_vals = ", ".join(col_desc["top_values"][:3])
                description_parts.append(
                    f"- **{col_name}** (categorical): "
                    f"{unique} unique values. "
                    f"Top: {top_vals}"
                )
            elif "min_date" in col_desc:
                # Date column
                description_parts.append(
                    f"- **{col_name}** (date): "
                    f"Range [{col_desc['min_date']} to {col_desc['max_date']}]"
                )
            else:
                description_parts.append(f"- **{col_name}** ({col_type}): {non_null:,} values")
        
        # Add numeric summary if available
        if overview["numeric_summary"]:
            description_parts.append(f"")
            description_parts.append(f"**Numeric Summary:**")
            for col, stats in list(overview["numeric_summary"].items())[:5]:
                if isinstance(stats, dict) and "mean" in stats:
                    description_parts.append(
                        f"- {col}: Total={stats.get('count', 'N/A')}, "
                        f"Mean={stats.get('mean', 0):,.2f}, "
                        f"Std={stats.get('std', 0):,.2f}"
                    )
        
        # Add missing values info
        if overview["missing_values"]:
            description_parts.append(f"")
            description_parts.append(f"**Missing Values:**")
            for col, count in overview["missing_values"].items():
                pct = count / overview["total_rows"] * 100
                description_parts.append(f"- {col}: {count:,} missing ({pct:.1f}%)")
        
        return "\n".join(description_parts)
    
    def _to_native(self, value: Any) -> Any:
        """Convert numpy/pandas types to native Python types."""
        if pd.isna(value):
            return None
        if isinstance(value, (np.integer, np.int64, np.int32)):
            return int(value)
        if isinstance(value, (np.floating, np.float64, np.float32)):
            if np.isinf(value):
                return None
            return float(value)
        if isinstance(value, np.bool_):
            return bool(value)
        if isinstance(value, (np.ndarray, pd.Series)):
            return value.tolist()
        if isinstance(value, pd.Timestamp):
            return value.isoformat()
        return value
    
    def _convert_to_native_types(self, obj: Any) -> Any:
        """Recursively convert all numpy/pandas types to native Python types."""
        if isinstance(obj, dict):
            return {k: self._convert_to_native_types(v) for k, v in obj.items()}
        elif isinstance(obj, list):
            return [self._convert_to_native_types(item) for item in obj]
        else:
            return self._to_native(obj)


# Singleton instance
file_service = FileService()
