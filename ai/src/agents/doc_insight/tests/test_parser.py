from ai.src.agents.doc_insight.services.parser import Parser

pdf_path, output_dir = "ai\src\agents\doc_insight\tests\docs\one_page_col.pdf", "ai\src\agents\doc_insight\extracted_text"

parser = Parser(pdf_path, output_dir)

parser.convert_to_markdown()