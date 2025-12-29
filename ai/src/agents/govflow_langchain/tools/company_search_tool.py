"""
Company Search Tool for GovFlow LangChain

Searches for companies in the database by name or IU (identifiant unique).
"""
import json
from typing import Optional
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from ai.src.agents.govflow_langchain.db.db_utils import (
    find_closest_company_matches,
    get_company_name_by_iu
)


class CompanySearchInput(BaseModel):
    """Input schema for company search"""
    company_name: Optional[str] = Field(
        default=None,
        description="Company name to search (partial match OK, fuzzy search enabled)"
    )
    company_iu: Optional[str] = Field(
        default=None,
        description="Company IU (identifiant unique - 8 digit number) if known"
    )


def search_company(
    company_name: Optional[str] = None,
    company_iu: Optional[str] = None
) -> str:
    """
    Search for a company in the government database by name or IU.
    
    This tool performs:
    - Exact lookup by IU (8-digit identifier)
    - Fuzzy search by company name with similarity scores
    - Returns top 3 matches for name searches
    
    Args:
        company_name: Company name (partial match OK)
        company_iu: Company IU (8-digit number)
    
    Returns:
        JSON string with search results including company names, IUs, and similarity scores
    """
    print(f"[COMPANY SEARCH TOOL] Searching - name: {company_name}, iu: {company_iu}")
    
    # Case 1: Direct IU lookup
    if company_iu:
        company_name_result = get_company_name_by_iu(company_iu)
        
        if company_name_result:
            result = {
                "status": "found",
                "exact_match": True,
                "company": {
                    "company_name": company_name_result,
                    "iu": company_iu
                },
                "message": f"Company found: {company_name_result} (IU: {company_iu})"
            }
        else:
            result = {
                "status": "not_found",
                "exact_match": False,
                "message": f"No company found with IU {company_iu}"
            }
        
        return json.dumps(result, ensure_ascii=False)
    
    # Case 2: Fuzzy name search
    if company_name:
        matches = find_closest_company_matches(company_name, limit=3)
        
        if not matches:
            result = {
                "status": "not_found",
                "message": f"No companies found matching '{company_name}'",
                "suggestion": "Please provide the IU manually or try a different company name"
            }
        else:
            # Format matches for readable output
            companies_list = []
            for match in matches:
                companies_list.append({
                    "company_name": match["company_name"],
                    "iu": match["iu"],
                    "similarity": match.get("similarity", "N/A")
                })
            
            result = {
                "status": "found",
                "exact_match": False,
                "matches": companies_list,
                "count": len(companies_list),
                "message": f"Found {len(companies_list)} matching compan{'y' if len(companies_list) == 1 else 'ies'}"
            }
        
        return json.dumps(result, ensure_ascii=False)
    
    # Case 3: No parameters provided
    result = {
        "status": "error",
        "message": "Please provide either company name or IU to search"
    }
    
    return json.dumps(result, ensure_ascii=False)


# Create the LangChain tool
company_search_tool = StructuredTool.from_function(
    name="search_company",
    description=(
        "Search for a company in the government database by name or IU. "
        "Use this when user mentions a company name, asks about a company's IU, "
        "or needs company information. Returns exact match for IU searches, "
        "or top 3 fuzzy matches for name searches with similarity scores."
    ),
    func=search_company,
    args_schema=CompanySearchInput,
    return_direct=False
)
