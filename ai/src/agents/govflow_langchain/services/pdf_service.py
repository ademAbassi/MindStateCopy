"""
Robust PDF text extraction service with multiple fallback strategies.
Handles: native PDFs, scanned PDFs, corrupted PDFs, password-protected PDFs, etc.
"""
import os
import logging
from typing import Optional

# Multiple extraction libraries for robustness
try:
    import PyPDF2
except ImportError:
    PyPDF2 = None

try:
    import pdfplumber
except ImportError:
    pdfplumber = None

try:
    from pdfminer.high_level import extract_text as pdfminer_extract
except ImportError:
    pdfminer_extract = None

try:
    from pdf2image import convert_from_path
    import pytesseract
    OCR_AVAILABLE = True
except ImportError:
    OCR_AVAILABLE = False

log = logging.getLogger(__name__)


class PdfService:
    """
    Robust PDF extraction service with multiple strategies.
    
    Extraction strategies (in order):
    1. PyPDF2: Fast, works for standard native PDFs
    2. pdfplumber: Better for complex layouts, tables
    3. pdfminer: More robust for corrupted/non-standard PDFs
    4. OCR (Tesseract): Last resort for scanned/image PDFs
    """
    
    def extract(self, path: str) -> str:
        """
        Extract text from PDF using multiple strategies with fallback.
        
        Args:
            path: Path to PDF file
        
        Returns:
            Extracted text (guaranteed non-empty if file is readable)
        
        Raises:
            ValueError: If all extraction methods fail
        """
        if not os.path.exists(path):
            raise ValueError(f"PDF file not found: {path}")
        
        log.info(f"[PDF SERVICE] Starting extraction for: {os.path.basename(path)}")
        
        # Strategy 1: PyPDF2 (fastest for native PDFs)
        text = self._try_pypdf2(path)
        if text and len(text.strip()) > 50:  # Meaningful text threshold
            log.info(f"[PDF SERVICE] ✅ Extracted with PyPDF2 ({len(text)} chars)")
            return text
        
        # Strategy 2: pdfplumber (better for tables/complex layouts)
        text = self._try_pdfplumber(path)
        if text and len(text.strip()) > 50:
            log.info(f"[PDF SERVICE] ✅ Extracted with pdfplumber ({len(text)} chars)")
            return text
        
        # Strategy 3: pdfminer (robust for corrupted PDFs)
        text = self._try_pdfminer(path)
        if text and len(text.strip()) > 50:
            log.info(f"[PDF SERVICE] ✅ Extracted with pdfminer ({len(text)} chars)")
            return text
        
        # Strategy 4: OCR (last resort for scanned/image PDFs)
        text = self._try_ocr(path)
        if text and len(text.strip()) > 20:  # Lower threshold for OCR
            log.info(f"[PDF SERVICE] ✅ Extracted with OCR ({len(text)} chars)")
            return text
        
        # All strategies failed
        raise ValueError(
            f"Could not extract text from PDF '{os.path.basename(path)}' using any method. "
            "The file may be empty, corrupted, password-protected, or contain only images with no recognizable text."
        )
    
    def _try_pypdf2(self, path: str) -> Optional[str]:
        """Extract with PyPDF2 (fast, standard PDFs)."""
        if not PyPDF2:
            return None
        
        try:
            with open(path, 'rb') as file:
                reader = PyPDF2.PdfReader(file)
                
                if reader.is_encrypted:
                    log.warning("[PDF SERVICE] PyPDF2: PDF is encrypted")
                    return None
                
                text_parts = []
                for page_num in range(len(reader.pages)):
                    page = reader.pages[page_num]
                    text_parts.append(page.extract_text() or "")
                
                return "\n".join(text_parts)
        
        except Exception as e:
            log.debug(f"[PDF SERVICE] PyPDF2 failed: {type(e).__name__}: {str(e)[:100]}")
            return None
    
    def _try_pdfplumber(self, path: str) -> Optional[str]:
        """Extract with pdfplumber (better for tables/layouts)."""
        if not pdfplumber:
            return None
        
        try:
            with pdfplumber.open(path) as pdf:
                text_parts = []
                for page in pdf.pages:
                    page_text = page.extract_text()
                    if page_text:
                        text_parts.append(page_text)
                
                return "\n".join(text_parts)
        
        except Exception as e:
            log.debug(f"[PDF SERVICE] pdfplumber failed: {type(e).__name__}: {str(e)[:100]}")
            return None
    
    def _try_pdfminer(self, path: str) -> Optional[str]:
        """Extract with pdfminer (robust for corrupted PDFs)."""
        if not pdfminer_extract:
            return None
        
        try:
            text = pdfminer_extract(path)
            return text
        
        except Exception as e:
            log.debug(f"[PDF SERVICE] pdfminer failed: {type(e).__name__}: {str(e)[:100]}")
            return None
    
    def _try_ocr(self, path: str) -> Optional[str]:
        """Extract with OCR (last resort for scanned PDFs)."""
        if not OCR_AVAILABLE:
            log.debug("[PDF SERVICE] OCR libraries not available")
            return None
        
        try:
            log.info("[PDF SERVICE] Attempting OCR extraction (this may take time)...")
            pages = convert_from_path(path, dpi=300)  # Higher DPI for better OCR
            
            text_parts = []
            for i, page in enumerate(pages, start=1):
                page_text = pytesseract.image_to_string(page, lang='fra+eng+ara')
                if page_text.strip():
                    text_parts.append(page_text)
                log.debug(f"[PDF SERVICE] OCR page {i}/{len(pages)} processed")
            
            return "\n".join(text_parts)
        
        except Exception as e:
            log.warning(f"[PDF SERVICE] OCR failed: {type(e).__name__}: {str(e)[:100]}")
            return None
