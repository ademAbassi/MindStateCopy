from ai.src.agents.doc_insight.services.parser import Parser
from io import BytesIO

pdf_files = [
    "ai/src/agents/doc_insight/tests/docs/only_text.pdf",
    "ai/src/agents/doc_insight/tests/docs/scanned_with_img.pdf",
    "ai/src/agents/doc_insight/tests/docs/sample-tables.pdf",
]

uploaded_pdfs = [BytesIO(open(pdf, "rb").read()) for pdf in pdf_files]

parser = Parser(uploaded_pdfs)

texts = parser.get_pdf_texts()

parser.save_texts_to_files(texts, pdf_files)
parser.save_texts_to_files(texts, pdf_files)