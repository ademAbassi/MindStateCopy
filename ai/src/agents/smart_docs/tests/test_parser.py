from ai.src.agents.smart_docs.services.parser import Parser

pdf_path, output_dir = "ai/src/agents/smart_docs/tests/docs/one_page_col.pdf", "ai/src/agents/smart_docs/extracted_text"

parser = Parser(pdf_path, output_dir)

parser.convert_to_markdown()