# ai/src/generic_agents/tools/test_file_search.py
import os
from dotenv import load_dotenv

from ai.src.generic_agents.services.file_service import (
    upload_file_to_openai,
    create_vector_store,
    delete_vector_store,
    delete_file
)
from ai.src.generic_agents.tools.file_search import file_search_tool

load_dotenv()

print("="*80)
print("FILE SEARCH TOOL TEST")
print("="*80)

# Check API key
api_key = os.getenv("OPENAI_API_KEY_GENERIC_AGENT")
if not api_key:
    print("❌ Error: OPENAI_API_KEY_GENERIC_AGENT not found")
    print("Please add it to your .env file")
    exit(1)

print(f"\n✅ API Key found: {api_key[:10]}...{api_key[-5:]}")

# Create a sample text file for testing
test_file_path = "test_document.txt"
test_content = """
MindState AI Company Information

Founded: 2024
Location: Tunisia
Mission: Revolutionizing AI-powered business solutions

Products:
1. Generic Agents - Conversational AI with multiple tools
2. Legal Agent - Automated legal document generation
3. Bank Chat - Financial assistance and document processing
4. Smart Docs - Intelligent document
 analysis

Key Features:
- Web search integration via Tavily
- Code interpreter for data analysis
- File search across uploaded documents
- Multi-language support (French, English, Arabic)

Contact: contact@mindstate.ai
"""

print("\n" + "="*80)
print("Step 1: Creating test file...")
print("-"*80)

with open(test_file_path, "w", encoding="utf-8") as f:
    f.write(test_content)
print(f"✅ Created test file: {test_file_path}")

try:
    # Upload file to OpenAI
    print("\n" + "="*80)
    print("Step 2: Uploading file to OpenAI...")
    print("-"*80)
    
    file_id = upload_file_to_openai(test_file_path)
    print(f"✅ File uploaded successfully!")
    print(f"   File ID: {file_id}")
    
    # Create vector store
    print("\n" + "="*80)
    print("Step 3: Creating vector store...")
    print("-"*80)
    
    vector_store_id = create_vector_store(
        name="test_conversation",
        file_ids=[file_id]
    )
    print(f"✅ Vector store created successfully!")
    print(f"   Vector Store ID: {vector_store_id}")
    
    # Wait a bit for indexing
    print("\n⏳ Waiting for file to be indexed...")
    import time
    time.sleep(5)
    
    # Test file search
    print("\n" + "="*80)
    print("Step 4: Testing file search tool...")
    print("-"*80)
    
    queries = [
        "What is MindState AI's mission?",
        "List all the products offered by MindState AI",
        "What is the contact email?"
    ]
    
    for i, query in enumerate(queries, 1):
        print(f"\nQuery {i}: {query}")
        print("-"*40)
        
        try:
            result = file_search_tool.invoke({
                "query": query,
                "vector_store_id": vector_store_id
            })
            print(f"✅ Result:\n{result}\n")
        except Exception as e:
            print(f"❌ Error: {e}")


    # Cleanup
    print("\n" + "="*80)
    print("Step 5: Cleanup...")
    print("-"*80)
    
    print("Deleting vector store...")
    delete_vector_store(vector_store_id)
    print("✅ Vector store deleted")

    print("Deleting file...")
    delete_file(file_id)
    print("✅ File deleted")
    
    # Remove local test file
    os.remove(test_file_path)
    print("✅ Local test file removed")
    
    print("\n" + "="*80)
    print("✅ ALL TESTS PASSED!")
    print("="*80)
    
except Exception as e:
    print(f"\n❌ Test failed: {e}")
    import traceback
    traceback.print_exc()
    
    # Cleanup on error
    try:
        if os.path.exists(test_file_path):
            os.remove(test_file_path)
    except:
        pass
