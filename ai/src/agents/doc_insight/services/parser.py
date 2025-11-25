import os
import fitz  # PyMuPDF
import pytesseract
from PIL import Image


class Parser:
    def __init__(self, pdf_path, output_dir):
        self.pdf_path = pdf_path
        self.output_dir = output_dir

    # ---------------------------------------------------------
    # 1. Pure PyMuPDF Text Extraction (replaces pdfplumber)
    # ---------------------------------------------------------
    def extract_text_with_layout(self):
        """
        Extracts structured text using PyMuPDF only.
        Returns: list[page][ {text, font_size, font} ]
        """
        doc = fitz.open(self.pdf_path)
        all_pages = []

        for page in doc:
            blocks = page.get_text("dict")["blocks"]
            page_content = []

            for b in blocks:
                if b["type"] == 0:  # Text block
                    for line in b["lines"]:
                        for span in line["spans"]:
                            page_content.append({
                                "text": span["text"].strip(),
                                "font_size": span["size"],
                                "font": span["font"]
                            })

            all_pages.append(page_content)

        doc.close()
        return all_pages

    # ---------------------------------------------------------
    # 2. PyMuPDF Table Extraction (replaces Camelot)
    # ---------------------------------------------------------
    def extract_tables_without_camelot(self):
        """
        Uses PyMuPDF built-in table detection instead of Camelot.
        Returns Markdown tables.
        """
        doc = fitz.open(self.pdf_path)
        table_mds = []

        for page in doc:
            try:
                tables = page.find_tables()
            except Exception:
                tables = None

            if not tables or not tables.tables:
                table_mds.append(None)
                continue

            md_tables = []
            for tbl in tables.tables:
                df = tbl.to_pandas()
                md_tables.append(df.to_markdown(index=False))

            # Join multiple tables on page
            table_mds.append("\n\n".join(md_tables))

        doc.close()
        return table_mds

    # ---------------------------------------------------------
    # 3. Image extraction + OCR
    # ---------------------------------------------------------
    def extract_images_and_ocr(self, ocr_lang="eng"):
        doc = fitz.open(self.pdf_path)
        image_md_blocks = []

        for page_idx, page in enumerate(doc):
            images = page.get_images(full=True)

            for i, img in enumerate(images):
                xref = img[0]
                pix = fitz.Pixmap(doc, xref)

                img_path = os.path.join(
                    self.output_dir,
                    f"page_{page_idx+1}_img_{i+1}.png"
                )

                if pix.n < 5:
                    pix.save(img_path)
                else:
                    pix = fitz.Pixmap(fitz.csRGB, pix)
                    pix.save(img_path)

                pix = None

                # OCR
                try:
                    text = pytesseract.image_to_string(
                        Image.open(img_path), lang=ocr_lang
                    ).strip()
                except Exception:
                    text = ""

                md = f"![Image_{page_idx+1}_{i+1}]({img_path})\n\n"
                if text:
                    md += f"> OCR Detected Text:\n> {text}\n\n"

                image_md_blocks.append(md)

        doc.close()
        return image_md_blocks

    # ---------------------------------------------------------
    # 4. Combine everything into Markdown
    # ---------------------------------------------------------
    def convert_to_markdown(self, output_dir=None, ocr_lang="eng"):
        if output_dir is None:
            output_dir = self.output_dir

        if not os.path.exists(output_dir):
            os.makedirs(output_dir)

        # Extract all pieces
        text_blocks = self.extract_text_with_layout()
        table_mds = self.extract_tables_without_camelot()
        image_md_blocks = self.extract_images_and_ocr(ocr_lang)

        markdown_output = []

        for page_idx, spans in enumerate(text_blocks):
            markdown_output.append(f"\n## Page {page_idx+1}\n")

            for b in spans:
                text = b["text"]
                if not text:
                    continue

                if "Bold" in b["font"]:
                    text = f"**{text}**"
                elif "Italic" in b["font"]:
                    text = f"*{text}*"

                markdown_output.append(text)

            markdown_output.append("\n")

            # Add tables for this page
            if table_mds[page_idx]:
                markdown_output.append(f"\n### Extracted Table {page_idx+1}\n")
                markdown_output.append(table_mds[page_idx])

        # Images + OCR
        if image_md_blocks:
            markdown_output.append("\n## Images and OCR\n")
            markdown_output.extend(image_md_blocks)

        # Write file
        final_md = "\n".join(markdown_output)
        output_md_path = os.path.join(output_dir, "extracted_pdf.md")

        with open(output_md_path, "w", encoding="utf-8") as f:
            f.write(final_md)

        return final_md

from parser import Parser

pdf_path = "ai/src/agents/doc_insight/tests/docs/one_page_col.pdf"
output_dir = "output"

parser = Parser(pdf_path, output_dir)

md = parser.convert_to_markdown(output_dir=output_dir, ocr_lang="eng")

print("----- Markdown Extracted -----")
print(md[:1000], "...")  # print first 1000 chars
print("\nMarkdown saved to:", output_dir + "/extracted_pdf.md")