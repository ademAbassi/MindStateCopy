import os
from src.agents.doc_insight.services.agent import ConversationalDocInsightAgent
from src.agents.doc_insight.services.parser import Parser
from src.clients.object.minio_storage import upload_file

# === Step 1️: Upload File To MinIO ===
#for now until the integration into the UI, we will be using local_pdf_path to simulate UI upload
local_pdf_path = "ai/src/agents/doc_insight/tests/docs/one_page_col.pdf"

bucket_name = "documents"
object_name = upload_file(local_pdf_path, bucket_name=bucket_name)

# === Step 2: Process it directly from MinIO ===
parser = Parser(object_name=object_name, output_dir="temp", bucket_name=bucket_name)

# === Step 3: Exract Text From PDF and Return Markdown Format ===
document_markdown = parser.convert_to_markdown()

# === Step 4: Run the Conversational Agent ===
agent = ConversationalDocInsightAgent(
    document_markdown=document_markdown,
    session_id="user_123"
)
result = agent.run("Can you summarize this document for me?")
print('first task was')
print('-----------')
print(result["task"])
print('-----------')
print('results are')
print(result["result"])

# response = agent.continue_conversation("What are the key insights or findings mentioned?")
# print('second task was')
# print('-----------')
# print(response["task"])
# print('-----------')
# print('results are')
# print(response["result"])
# print(response)

# agent.reset_memory()
# print('memory reset')

# internal_rules = """
# 1. The header must contain the company's name.
# 2. The signature should be on the bottom left.
# 3. All the text paragraphs should be in Arial and have a font size of 12.
# 4. The sections should be in no less than 14 pt bold font.
# 5. The footer must include the page number centered at the bottom.
# """
# agent = ConversationalDocInsightAgent(document_markdown, internal_rules)
# result = agent.run("Is the document compliant to the internal rules?")
# print('third task was')
# print('-----------')
# print(result["task"])
# print('-----------')
# print('results are')
# print(result["result"])