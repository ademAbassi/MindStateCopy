from ai.src.agents.doc_insight.services.parser import Parser
from io import BytesIO

pdf_files = [
    "app\ai\src\agents\doc_insight\tests\docs\Hrchat – Feuille De Route Backend & Plan De Travail.pdf",
]
uploaded_pdfs = [BytesIO(open(pdf, "rb").read()) for pdf in pdf_files]

parser = Parser(uploaded_pdfs)

texts = parser.get_pdf_texts()

parser.save_texts_to_files(texts, pdf_files)