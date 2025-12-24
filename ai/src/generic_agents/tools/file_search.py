# ai/src/generic_agents/tools/file_search.py
import os
from typing import Optional
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from openai import OpenAI

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY_GENERIC_AGENT"))


class FileSearchInput(BaseModel):
    """ Input schema for file search tool """
    query: str = Field(
        description="Search query to find information in uploaded files"
    )
    vector_store_id: str = Field(
        description="Vector store ID containing the files to search"
    )


def file_search_func(query: str, vector_store_id: str) -> str:
    """ Search through uploaded files using OpenAI file search """
    try:
        response = client.responses.create(
            model="gpt-4.1",
            tools=[{
                "type": "file_search",
                "vector_store_ids": [vector_store_id]
            }],
            tool_choice="required",
            input=query
        )
        
        return response.output_text
        
    except Exception as e:
        return f"File search failed: {str(e)}"


file_search_tool = StructuredTool.from_function(
    name="file_search",
    description=(
        "Search through uploaded files and documents in the conversation. "
        "Use this tool to find specific information, answer questions based on "
        "uploaded documents, or retrieve data from files the user has shared. "
        "The tool searches across all files in the current conversation's vector store."
    ),
    func=file_search_func,
    args_schema=FileSearchInput,
)
