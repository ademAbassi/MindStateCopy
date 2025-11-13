import os
import fitz  # PyMuPDF library
import pdfplumber
import camelot
import pytesseract
from PIL import Image
from src.clients.object.minio_storage import download_file, upload_file
from src.agents.doc_insight.utils.logger import log

class Parser:
    def __init__(self, object_name, output_dir, bucket_name="documents"):
        self.object_name = object_name
        self.output_dir = output_dir
        self.bucket_name = bucket_name

    def extract_text_with_layout(self):
        """
        Extracts structured text blocks with positions using PyMuPDF.
        Returns a list of dicts with {text, bbox, font_size, font_name}.
        """
        doc = fitz.open(self.pdf_path)
        all_pages = []

        for page_idx, page in enumerate(doc):
            blocks = page.get_text("dict")["blocks"]
            page_content = []

            for b in blocks:
                if b["type"] == 0:  # text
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

    def extract_tables_with_camelot(self):
        """
        Extract tables using Camelot (works for vector PDFs).
        Saves each table as a markdown file and returns Markdown strings.
        """

        try:
            tables = camelot.read_pdf(self.pdf_path, pages="all", flavor="lattice")
        except Exception:
            tables = camelot.read_pdf(self.pdf_path, pages="all", flavor="stream")

        table_mds = []
        for i, table in enumerate(tables):
            table_md = table.df.to_markdown(index=False)
            # table_path = os.path.join(output_dir, f"table_{i+1}.md")
            # with open(table_path, "w", encoding="utf-8") as f:
            #     f.write(table_md)
            table_mds.append(table_md)
        return table_mds

    def extract_text_with_pdfplumber(self):
        """
        Extracts text in natural reading order using pdfplumber (useful for layout).
        """

        pages_text = []
        with pdfplumber.open(self.pdf_path) as pdf:
            for page in pdf.pages:
                text = page.extract_text(x_tolerance=2, y_tolerance=2)
                pages_text.append(text)
        return pages_text

    def extract_images_and_ocr(self, ocr_lang="eng"):
        """
        Extracts images from the PDF and applies OCR to detect text in images.
        Returns Markdown image links and OCR text blocks.
        """

        doc = fitz.open(self.pdf_path)
        image_md_blocks = []

        for page_index, page in enumerate(doc):
            images = page.get_images(full=True)
            for i, img in enumerate(images):
                xref = img[0]
                pix = fitz.Pixmap(doc, xref)

                if pix.n < 5:  # RGB
                    img_path = os.path.join(self.output_dir, f"page_{page_index+1}_img_{i+1}.png")
                    pix.save(img_path)
                else:  # CMYK → RGB
                    pix = fitz.Pixmap(fitz.csRGB, pix)
                    img_path = os.path.join(self.output_dir, f"page_{page_index+1}_img_{i+1}.png")
                    pix.save(img_path)
                pix = None

                # OCR text
                try:
                    text = pytesseract.image_to_string(Image.open(img_path), lang=ocr_lang).strip()
                except Exception:
                    text = ""

                md_block = f"![Image_{page_index+1}_{i+1}]({img_path})\n\n"
                if text:
                    md_block += f"> OCR Detected Text:\n> {text}\n\n"

                image_md_blocks.append(md_block)

        doc.close()
        return image_md_blocks

    def convert_to_markdown(self, ocr_lang="eng"):
        """
        Extracts text, tables, and images from a PDF stored in MinIO
        and uploads the resulting Markdown file back to MinIO.
        """
        
        if not os.path.exists(self.output_dir):
            os.makedirs(self.output_dir)

        # === Step 1: Download PDF from MinIO ===
        local_pdf_path = os.path.join(self.output_dir, "temp.pdf")

        download_file(self.bucket_name, self.object_name, local_pdf_path)

        # === Step 2: Extract Text and Layout ===
        text_blocks = self.extract_text_with_layout(local_pdf_path)

        # === Step 3: Extract with pdfplumber (better structure) ===
        plumber_text = self.extract_text_with_pdfplumber(local_pdf_path)

        # === Step 4: Extract Tables ===
        table_mds = self.extract_tables_with_camelot(local_pdf_path)

        # === Step 5: Extract Images + OCR ===
        image_md_blocks = self.extract_images_and_ocr(local_pdf_path, ocr_lang)

        # === Step 6: Build Markdown ===
        markdown_output = []
        for page_idx, blocks in enumerate(text_blocks):
            markdown_output.append(f"\n## Page {page_idx+1}\n")

            # Use plumber text if available
            if page_idx < len(plumber_text) and plumber_text[page_idx]:
                markdown_output.append(plumber_text[page_idx])
            else:
                for b in blocks:
                    text = b["text"]
                    if not text:
                        continue
                    if "Bold" in b["font"]:
                        text = f"**{text}**"
                    elif "Italic" in b["font"]:
                        text = f"*{text}*"
                    markdown_output.append(text)
            markdown_output.append("\n")

            # Insert any found tables
            if page_idx < len(table_mds):
                markdown_output.append(f"\n### Extracted Table {page_idx+1}\n")
                markdown_output.append(table_mds[page_idx])

        # Append OCR images at the end
        if image_md_blocks:
            markdown_output.append("\n## Images and OCR\n")
            markdown_output.extend(image_md_blocks)

        # === Step 7: Save Markdown locally then upload to MinIO ===
        final_md = "\n".join(markdown_output)
        output_md_path = os.path.join(self.output_dir, "extracted_pdf.md")

        with open(output_md_path, "w", encoding="utf-8") as f:
            f.write(final_md)

        log.info(f"Uploading extracted markdown to MinIO")
        md_object_name = f"{os.path.splitext(self.object_name)[0]}_parsed.md"
        upload_file(output_md_path, bucket_name=self.bucket_name, object_name=md_object_name)

        log.info(f"Markdown saved to MinIO as {md_object_name}")

        # Clean up temporary local files
        os.remove(local_pdf_path)
        os.remove(output_md_path)

        return final_md
    