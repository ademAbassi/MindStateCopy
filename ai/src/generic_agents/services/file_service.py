# ai/src/generic_agents/services/file_service.py
import os
from typing import List, Optional
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY_GENERIC_AGENT"))


def upload_file_to_openai(file_path: str) -> str:
    """ Upload a file to OpenAI for use with assistants/vector stores """
    with open(file_path, "rb") as file:
        uploaded_file = client.files.create(
            file=file,
            purpose="assistants"
        )
    return uploaded_file.id


def create_vector_store(name: str, file_ids: List[str]) -> str:
    """ Create a vector store and attach files to it """
    vector_store = client.vector_stores.create(
        name=name,
        file_ids=file_ids
    )
    return vector_store.id


def add_files_to_vector_store(vector_store_id: str, file_ids: List[str]) -> None:
    """ Add files to an existing vector store """
    client.vector_stores.file_batches.create(
        vector_store_id=vector_store_id,
        file_ids=file_ids
    )


def delete_vector_store(vector_store_id: str) -> None:
    """ Delete a vector store (cleanup) """
    client.vector_stores.delete(vector_store_id)


def delete_file(file_id: str) -> None:
    """ Delete a file from OpenAI (cleanup) """
    client.files.delete(file_id)


def get_or_create_vector_store(conversation_id: str, file_ids: List[str], existing_vector_store_id: Optional[str] = None) -> str:
    """ Get existing vector store or create new one for conversation """
    if existing_vector_store_id:
        # Add new files to existing vector store
        if file_ids:
            add_files_to_vector_store(existing_vector_store_id, file_ids)
        return existing_vector_store_id
    else:
        # Create new vector store with files
        return create_vector_store(
            name=f"conversation_{conversation_id}",
            file_ids=file_ids
        )
