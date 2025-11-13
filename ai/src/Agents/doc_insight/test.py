from ai.src.agents.doc_insight.services.agent import ConversationalDocInsightAgent
from ai.src.agents.doc_insight.services.parser import Parser

pdf_path = "ai/src/agents/doc_insight/tests/docs/one_page_col.pdf"
output_dir = "ai/src/agents/doc_insight/extracted_text"

parser= Parser(pdf_path, output_dir)

document_markdown = parser.convert_to_markdown()

agent = ConversationalDocInsightAgent(document_markdown)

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