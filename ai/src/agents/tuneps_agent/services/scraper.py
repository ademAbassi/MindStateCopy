# ai/src/agents/tuneps_agent/services/scraper.py
"""
TUNEPS.tn Web Scraper using Selenium.
Scrapes public tenders from the Tunisian National E-Procurement System.
Automatically indexes new tenders into Qdrant after scraping.
"""
import os
import re
import time
from datetime import datetime
from typing import List, Dict, Any, Optional
from dataclasses import dataclass

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import TimeoutException, NoSuchElementException
from webdriver_manager.chrome import ChromeDriverManager
from sqlalchemy.orm import Session

from ..config import (
    TUNEPS_BASE_URL,
    SCRAPE_DELAY_SECONDS,
    MAX_PAGES_PER_SCRAPE,
    HEADLESS_BROWSER,
)
from ..db.models import Tender, TenderLot, ScrapingLog
from ..utils.logger import log


def parse_french_date(date_str: str, include_time: bool = False) -> Optional[datetime]:
    """
    Parse French date format DD/MM/YYYY or DD-MM-YYYY to datetime.
    Optionally includes time parsing (HH:MM or HH:MM:SS).
    Returns None if parsing fails.
    """
    if not date_str:
        return None
    
    date_str = date_str.strip()
    
    # Try date+time formats first if include_time is True
    formats = []
    if include_time:
        formats = [
            "%d/%m/%Y %H:%M",     # 20/01/2026 10:00
            "%d/%m/%Y %H:%M:%S",  # 20/01/2026 10:00:00
            "%d-%m-%Y %H:%M",     # 20-01-2026 10:00
            "%d-%m-%Y %H:%M:%S",  # 20-01-2026 10:00:00
            "%Y-%m-%d %H:%M",     # 2026-01-20 10:00
            "%Y-%m-%d %H:%M:%S",  # 2026-01-20 10:00:00
        ]
    
    # Add date-only formats
    formats.extend([
        "%d/%m/%Y",      # 20/01/2026
        "%d-%m-%Y",      # 20-01-2026
        "%d/%m/%y",      # 20/01/26
        "%d-%m-%y",      # 20-01-26
        "%Y-%m-%d",      # 2026-01-20 (ISO format fallback)
    ])
    
    for fmt in formats:
        try:
            return datetime.strptime(date_str, fmt)
        except ValueError:
            continue
    
    log.debug(f"Could not parse date: {date_str}")
    return None


@dataclass
class TenderData:
    """Data class for scraped tender information."""
    reference: str
    title: str
    organization: str = ""
    category: str = ""
    subcategory: str = ""
    publication_date: Optional[datetime] = None
    deadline: Optional[datetime] = None
    opening_date: Optional[datetime] = None
    currency: str = "TND"
    documents_required: str = ""
    url: str = ""
    raw_content: str = ""
    region: str = ""
    status: str = "active"


class TunepsScraper:
    """
    Selenium-based scraper for TUNEPS.tn public procurement portal.
    """
    
    def __init__(self, headless: bool = None):
        self.headless = headless if headless is not None else HEADLESS_BROWSER
        self.driver: Optional[webdriver.Chrome] = None
        self.base_url = TUNEPS_BASE_URL
        self.current_page = 0
        
    def __enter__(self):
        self.start()
        return self
    
    def __exit__(self, exc_type, exc_val, exc_tb):
        self.close()
    
    def start(self):
        """Initialize the Selenium browser."""
        log.info(f"Starting Selenium browser (headless={self.headless})")
        
        options = Options()
        if self.headless:
            options.add_argument("--headless=new")
        options.add_argument("--no-sandbox")
        options.add_argument("--disable-dev-shm-usage")
        options.add_argument("--window-size=1920,1080")
        options.add_argument("--disable-gpu")
        options.add_argument("--disable-extensions")
        options.add_argument("--lang=fr")
        
        # CRITICAL: Anti-bot detection evasion
        options.add_argument("--disable-blink-features=AutomationControlled")
        options.add_experimental_option("excludeSwitches", ["enable-automation"])
        options.add_experimental_option("useAutomationExtension", False)
        
        # Set a realistic User-Agent
        options.add_argument("user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
        
        # Enable JavaScript and allow all cookies
        options.add_argument("--enable-javascript")
        
        service = Service(ChromeDriverManager().install())
        self.driver = webdriver.Chrome(service=service, options=options)
        self.driver.implicitly_wait(5)  # Need enough time for Angular to render
        
        log.info("Selenium browser started successfully")
    
    def close(self):
        """Close the browser and cleanup."""
        if self.driver:
            self.driver.quit()
            self.driver = None
        log.info("Selenium browser closed")
    
    def wait_for_spinner_to_disappear(self, timeout: int = 5):
        """Wait for the loading spinner overlay to disappear, deleting it if it persists."""
        try:
            # Common Angular Material spinner backdrops
            spinners = [
                ".cdk-overlay-backdrop",
                ".loading-spinner-backdrop-class",
                ".mat-progress-spinner",
            ]
            
            for selector in spinners:
                try:
                    # Check if element exists first
                    elements = self.driver.find_elements(By.CSS_SELECTOR, selector)
                    if not elements:
                        continue
                        
                    # Wait for it to disappear
                    WebDriverWait(self.driver, timeout).until(
                        EC.invisibility_of_element_located((By.CSS_SELECTOR, selector))
                    )
                except TimeoutException:
                    log.warning(f"Spinner {selector} stuck, forcing removal...")
                    self.driver.execute_script(f"""
                        var elements = document.querySelectorAll('{selector}');
                        elements.forEach(function(el) {{ el.remove(); }});
                    """)
                except Exception:
                    pass
            
            time.sleep(0.5)
            
        except Exception as e:
            log.debug(f"Error handling spinner: {e}")

    def navigate_to_tenders(self) -> bool:
        """Navigate to the tenders listing page."""
        try:
            # Enable browser logging to capture console messages
            try:
                browser_logs = self.driver.get_log('browser')
                if browser_logs:
                    log.info(f"[CONSOLE] Browser logs: {browser_logs[:5]}")
            except Exception:
                pass  # Some browsers don't support get_log
            
            # Go directly to the offers page (optimized path)
            url = f"{self.base_url}/portail/offres"
            log.info(f"Navigating directly to {url}")
            
            # Try direct URL to consultations
            # User confirmed that /portail/offres is the correct URL
            for path in ["/portail/offres", "/portail/consultations"]:
                try:
                    log.info(f"[DEBUG] Trying direct URL: {self.base_url}{path}")
                    self.driver.get(f"{self.base_url}{path}")
                    time.sleep(1.0)  # Increased initial wait
                    # Check if we have a table or list
                    tables = self.driver.find_elements(By.TAG_NAME, "table")
                    if tables:
                        log.info(f"Found table at {path}")
                        
                        # IMPORTANT: Wait for table data to load (Angular lazy loading)
                        try:
                            WebDriverWait(self.driver, 15).until(
                                EC.presence_of_element_located((By.CSS_SELECTOR, "mat-row, .mat-row, table tbody tr"))
                            )
                            log.info("Table rows loaded successfully (direct URL)")
                        except TimeoutException:
                            log.warning("Table rows did not load within 15 seconds (direct URL).")
                            
                            # Save page source for debugging
                            try:
                                with open("tuneps_debug.html", "w", encoding="utf-8") as f:
                                    f.write(self.driver.page_source)
                                log.info("Saved page source to tuneps_debug.html")
                            except Exception as e:
                                log.warning(f"Could not save debug HTML: {e}")
                                
                            # Try clicking "Rechercher" button if it exists
                            try:
                                # First wait for any blocking spinner
                                self.wait_for_spinner_to_disappear()
                                
                                search_btn = self.driver.find_elements(By.XPATH, "//button[contains(text(), 'Rechercher')] | //button[contains(., 'Rechercher')]")
                                if search_btn:
                                    log.info("Found 'Rechercher' button...")
                                    button = search_btn[0]
                                    
                                    # Try standard click
                                    try:
                                        button.click()
                                        log.info("Clicked 'Rechercher' (standard)")
                                    except Exception as click_err:
                                        log.warning(f"Standard click failed ({click_err}), trying JS click...")
                                        self.driver.execute_script("arguments[0].click();", button)
                                        log.info("Clicked 'Rechercher' (JS)")
                                    
                                    # Wait again for rows
                                    WebDriverWait(self.driver, 15).until(
                                        EC.presence_of_element_located((By.CSS_SELECTOR, "mat-row, .mat-row, table tbody tr"))
                                    )
                                    log.info("Table rows loaded after clicking Search")
                            except Exception as e:
                                log.warning(f"Failed to click Search button: {e}")
                        
                        return True
                except Exception:
                    continue
            
            # Log current page structure for debugging
            log.info(f"Current URL: {self.driver.current_url}")
            log.info(f"Page title: {self.driver.title}")
            
            return True  # Continue anyway to try extracting from current page
            
        except Exception as e:
            log.error(f"Error navigating to tenders: {e}")
            return False
    
    def extract_tender_list(self) -> List[Dict[str, str]]:
        """Extract tender list from the current page."""
        tenders = []
        time.sleep(2)  # Wait for Angular to fully render table content
        
        # DEBUG: Log current URL and page title
        try:
            log.info(f"[DEBUG] Current URL: {self.driver.current_url}")
            log.info(f"[DEBUG] Page title: {self.driver.title}")
        except Exception as e:
            log.warning(f"[DEBUG] Could not get page info: {e}")
        
        # DEBUG: Log body text preview
        try:
            body = self.driver.find_element(By.TAG_NAME, "body")
            body_text = body.text[:300] if body.text else "EMPTY"
            log.info(f"[DEBUG] Body text preview: {body_text}")
        except Exception as e:
            log.warning(f"[DEBUG] Could not get body text: {e}")
        
        # DEBUG: Check for specific TUNEPS elements
        try:
            mat_tables = self.driver.find_elements(By.CSS_SELECTOR, "mat-table, .mat-table")
            mat_rows = self.driver.find_elements(By.CSS_SELECTOR, "mat-row, .mat-row")
            html_tables = self.driver.find_elements(By.TAG_NAME, "table")
            html_trs = self.driver.find_elements(By.TAG_NAME, "tr")
            log.info(f"[DEBUG] Found: mat_tables={len(mat_tables)}, mat_rows={len(mat_rows)}, tables={len(html_tables)}, trs={len(html_trs)}")
        except Exception as e:
            log.warning(f"[DEBUG] Element count check failed: {e}")
        
        # Try multiple selector strategies
        selectors = [
            # Angular Material table
            (By.CSS_SELECTOR, "mat-table mat-row"),
            (By.CSS_SELECTOR, ".mat-row"),
            # Standard HTML table
            (By.CSS_SELECTOR, "table tbody tr"),
            (By.CSS_SELECTOR, "table tr:not(:first-child)"),
            # Bootstrap/custom classes
            (By.CSS_SELECTOR, ".consultation-item"),
            (By.CSS_SELECTOR, ".tender-item"),
            (By.CSS_SELECTOR, ".list-group-item"),
            # Cards
            (By.CSS_SELECTOR, ".card"),
            (By.CSS_SELECTOR, "[class*='consultation']"),
            (By.CSS_SELECTOR, "[class*='tender']"),
            # ngFor items
            (By.CSS_SELECTOR, "[ng-reflect-ng-for-of]"),
        ]
        
        working_selector = None
        for by, selector in selectors:
            try:
                elements = self.driver.find_elements(by, selector)
                if elements and len(elements) > 0:
                    log.info(f"Found {len(elements)} elements with selector: {selector}")
                    working_selector = (by, selector)
                    for element in elements:
                        tender_info = self._extract_tender_row(element)
                        if tender_info.get("reference") or tender_info.get("title"):
                            tenders.append(tender_info)
                    if tenders:
                        break
            except Exception as e:
                log.debug(f"Selector {selector} failed: {e}")
                continue
        
        if not tenders:
            # Try to extract from page source using regex
            log.info("Trying regex extraction from page source...")
            tenders = self._extract_from_page_source()
        
        # PHASE 2: Capture URLs by clicking info buttons (one by one to avoid stale elements)
        # We use the reference from the URL to match to the correct tender
        if tenders and working_selector:
            # Build a lookup map by reference
            tender_by_ref = {t.get("reference"): t for t in tenders if t.get("reference")}
            tenders_need_url = [t for t in tenders if not t.get("url") and t.get("reference")]
            
            if tenders_need_url:
                log.info(f"Phase 2: Capturing URLs for {len(tenders_need_url)} tenders without URLs...")
                
                # Click through info buttons to capture URLs
                captured_count = 0
                max_attempts = len(tenders_need_url) + 5  # Allow some extra attempts for missed clicks
                
                for attempt in range(max_attempts):
                    if captured_count >= len(tenders_need_url):
                        break
                    
                    try:
                        time.sleep(0.5)
                        elements = self.driver.find_elements(*working_selector)
                        
                        # Find an element to click (one we haven't captured yet)
                        for idx, element in enumerate(elements):
                            try:
                                # Get reference from this row
                                cells = element.find_elements(By.TAG_NAME, "td")
                                if not cells:
                                    cells = element.find_elements(By.CSS_SELECTOR, "mat-cell, [class*='cell']")
                                
                                row_ref = None
                                if cells:
                                    # First cell usually has reference
                                    first_cell_text = cells[0].text.strip() if cells else ""
                                    if first_cell_text and first_cell_text.isdigit() and len(first_cell_text) >= 8:
                                        row_ref = first_cell_text
                                
                                # Skip if we already have URL for this reference
                                if row_ref and tender_by_ref.get(row_ref, {}).get("url"):
                                    continue
                                
                                # Find and click the info button in last cell
                                if cells and len(cells) > 0:
                                    last_cell = cells[-1]
                                    anchors = last_cell.find_elements(By.TAG_NAME, "a")
                                    
                                    if anchors:
                                        current_url = self.driver.current_url
                                        
                                        # Click the info button
                                        anchors[0].click()
                                        time.sleep(1.5)  # Wait for navigation
                                        
                                        # Capture the detail page URL
                                        detail_url = self.driver.current_url
                                        if "details" in detail_url and detail_url != current_url:
                                            # Extract reference from URL: /portail/offres/details/{id}/{reference}
                                            url_parts = detail_url.rstrip("/").split("/")
                                            if len(url_parts) >= 2:
                                                url_ref = url_parts[-1]  # Last part is the reference
                                                
                                                # Match to the correct tender
                                                if url_ref in tender_by_ref:
                                                    tender_by_ref[url_ref]["url"] = detail_url
                                                    log.info(f"[URL] Captured for {url_ref}: {detail_url}")
                                                    captured_count += 1
                                                else:
                                                    log.warning(f"[URL] Captured URL has unknown reference {url_ref}: {detail_url}")
                                        
                                        # Navigate back to the list page
                                        self.driver.back()
                                        time.sleep(1)
                                        break  # Re-find elements after navigation
                                        
                            except Exception as inner_e:
                                log.debug(f"Error processing element {idx}: {inner_e}")
                                continue
                                
                    except Exception as e:
                        log.warning(f"[URL] Error in Phase 2 attempt {attempt}: {e}")
                        try:
                            self.driver.back()
                            time.sleep(1)
                        except:
                            pass
        
        log.info(f"Extracted {len(tenders)} tenders from current page")
        return tenders
    
    def _extract_tender_row(self, element) -> Dict[str, str]:
        """
        Extract tender information from a row element.
        
        TUNEPS table structure (typical columns):
        | Reference | Organization | Pub Date | Title/Objet | Deadline | Time | Info |
        """
        info = {}
        try:
            text_content = element.text.strip()
            
            # DEBUG: Log what we're getting from the element
            # log.info(f"[DEBUG] Row text content (first 200 chars): {text_content[:200] if text_content else 'EMPTY'}")
            
            if not text_content:
                log.debug("[DEBUG] Empty text content, returning empty info")
                return info
            
            # Store raw content first
            info["raw_content"] = text_content[:2000]
            
            # Try to get structured data from cells
            cells = []
            try:
                cells = element.find_elements(By.TAG_NAME, "td")
                if not cells:
                    cells = element.find_elements(By.CSS_SELECTOR, "mat-cell")
                if not cells:
                    cells = element.find_elements(By.CSS_SELECTOR, "[class*='cell']")
            except Exception:
                pass
            
            # Extract cell texts
            cell_texts = []
            for cell in cells:
                try:
                    cell_texts.append(cell.text.strip())
                except Exception:
                    cell_texts.append("")
            
            # DEBUG: Log cell texts
            # log.info(f"[DEBUG] Found {len(cells)} cells, texts: {cell_texts[:6]}...")
            
            # TUNEPS has a consistent table structure:
            # [0]=Reference, [1]=Organization, [2]=PubDate, [3]=Title, [4]=Deadline+Time, [5]=empty, [6]=info button
            # TUNEPS table structure:
            # [0]=Reference, [1]=Organization, [2]=PubDate, [3]=Title, [4]=Deadline+Time
            # We relax the length check to capture rows with fewer cells
            if len(cell_texts) >= 3:
                # Direct positional extraction
                if cell_texts[0] and len(cell_texts[0]) > 3:  # Reference usually has some length
                    info["reference"] = cell_texts[0]
                
                if len(cell_texts) > 1 and cell_texts[1]:  # Organization
                    info["organization"] = cell_texts[1][:300]
                
                if len(cell_texts) > 2 and cell_texts[2]:  # Publication date
                    date_obj = parse_french_date(cell_texts[2][:10])
                    if date_obj:
                        info["publication_date"] = date_obj
                
                if len(cell_texts) > 3 and cell_texts[3]:  # Title
                    info["title"] = cell_texts[3][:500]
                
                if len(cell_texts) > 4 and cell_texts[4]:  # Deadline
                    date_obj = parse_french_date(cell_texts[4][:10])
                    if date_obj:
                        info["deadline"] = date_obj
                
                log.info(f"[EXTRACTION] reference={info.get('reference')}, title={info.get('title')[:50] if info.get('title') else None}...")
            
            # Fallback: parse from raw_content using regex if positional extraction failed OR was incomplete
            if not info.get("reference") or not info.get("title"):
                log.info(f"[EXTRACTION] Positional failed, trying raw_content parsing...")
                info = self._parse_from_raw_content(info, text_content)
            
            # Try to find detail page link (info button in last cell contains routerlink)
            try:
                # First try: look for info button specifically in the last cell (7th cell is "info")
                # TUNEPS uses mat-icon-button with routerlink containing the correct URL
                info_buttons = element.find_elements(By.CSS_SELECTOR, "button[routerlink], [routerlink]")
                for btn in info_buttons:
                    router_link = btn.get_attribute("routerlink")
                    if router_link and "details" in router_link:
                        # routerlink is like '/portail/offres/details/116926/20260100751'
                        if router_link.startswith("/"):
                            info["url"] = f"{self.base_url}{router_link}"
                        else:
                            info["url"] = f"{self.base_url}/{router_link}"
                        log.info(f"[URL] Found routerlink: {info['url']}")
                        break
                
                # Second try: check mat-icon-button elements (Angular Material buttons)
                if not info.get("url"):
                    mat_buttons = element.find_elements(By.CSS_SELECTOR, "button.mat-icon-button, button.mat-button, .mat-icon-button")
                    for btn in mat_buttons:
                        router_link = btn.get_attribute("routerlink")
                        if router_link and "details" in router_link:
                            if router_link.startswith("/"):
                                info["url"] = f"{self.base_url}{router_link}"
                            else:
                                info["url"] = f"{self.base_url}/{router_link}"
                            log.info(f"[URL] Found mat-button routerlink: {info['url']}")
                            break
                
                # Third try: look in cells for any element with routerlink
                if not info.get("url") and cells:
                    for cell in cells:
                        elems_with_link = cell.find_elements(By.CSS_SELECTOR, "[routerlink]")
                        for elem in elems_with_link:
                            router_link = elem.get_attribute("routerlink")
                            if router_link and "details" in router_link:
                                if router_link.startswith("/"):
                                    info["url"] = f"{self.base_url}{router_link}"
                                else:
                                    info["url"] = f"{self.base_url}/{router_link}"
                                log.info(f"[URL] Found routerlink in cell: {info['url']}")
                                break
                        if info.get("url"):
                            break
                
                # Fourth try: look for anchor tags with href
                if not info.get("url"):
                    links = element.find_elements(By.TAG_NAME, "a")
                    for link in links:
                        href = link.get_attribute("href")
                        if href and "details" in href.lower():
                            info["url"] = href
                            log.info(f"[URL] Found href: {info['url']}")
                            break
                
                # Note: URL extraction via clicking is handled separately in extract_tender_list
                # to avoid stale element references when navigating back and forth
            
                # FINAL FALLBACK: Construct URL from epBidMasterId column
                # TUNEPS stores the detail page ID in a column with class 'mat-column-epBidMasterId'
                # URL pattern: /portail/offres/details/{epBidMasterId}/{reference}
                if not info.get("url") and info.get("reference"):
                    try:
                        # Method 1: Look for the epBidMasterId cell with CSS selector
                        bid_id_cells = element.find_elements(By.CSS_SELECTOR, "[class*='epBidMasterId'], .mat-column-epBidMasterId, td.cdk-column-epBidMasterId")
                        for cell in bid_id_cells:
                            ep_bid_id = cell.text.strip()
                            if ep_bid_id and ep_bid_id.isdigit():
                                info["url"] = f"{self.base_url}/portail/offres/details/{ep_bid_id}/{info.get('reference')}"
                                log.info(f"[URL] Constructed from epBidMasterId (method 1): {info['url']}")
                                break
                        
                        # Method 2: Search through all cells for one containing only a 6-digit number (epBidMasterId pattern)
                        if not info.get("url") and cells:
                            for cell in cells:
                                try:
                                    cell_text = cell.text.strip()
                                    cell_class = cell.get_attribute("class") or ""
                                    
                                    # Check if this cell contains the epBidMasterId
                                    if "epBidMasterId" in cell_class or "MasterId" in cell_class:
                                        if cell_text and cell_text.isdigit() and len(cell_text) >= 5:
                                            info["url"] = f"{self.base_url}/portail/offres/details/{cell_text}/{info.get('reference')}"
                                            log.info(f"[URL] Constructed from cell class (method 2): {info['url']}")
                                            break
                                    
                                    # Also check for a 6-digit number that's not the reference
                                    if cell_text and cell_text.isdigit() and 5 <= len(cell_text) <= 7:
                                        if cell_text != info.get("reference"):
                                            # This could be the epBidMasterId
                                            info["url"] = f"{self.base_url}/portail/offres/details/{cell_text}/{info.get('reference')}"
                                            log.info(f"[URL] Constructed from numeric cell (method 2): {info['url']}")
                                            break
                                except Exception:
                                    pass
                        
                        # Method 3: Use JavaScript to extract epBidMasterId from the row
                        if not info.get("url"):
                            try:
                                js_result = self.driver.execute_script("""
                                    var row = arguments[0];
                                    var cells = row.querySelectorAll('td, .mat-cell');
                                    for (var i = 0; i < cells.length; i++) {
                                        var cell = cells[i];
                                        var classList = cell.className || '';
                                        if (classList.indexOf('epBidMasterId') !== -1 || classList.indexOf('MasterId') !== -1) {
                                            var text = cell.textContent.trim();
                                            if (text && /^\\d{5,7}$/.test(text)) {
                                                return text;
                                            }
                                        }
                                    }
                                    // Fallback: look for any 6-digit number in a cell
                                    for (var i = 0; i < cells.length; i++) {
                                        var text = cells[i].textContent.trim();
                                        if (/^\\d{5,7}$/.test(text)) {
                                            return text;
                                        }
                                    }
                                    return null;
                                """, element)
                                
                                if js_result and js_result.isdigit():
                                    info["url"] = f"{self.base_url}/portail/offres/details/{js_result}/{info.get('reference')}"
                                    log.info(f"[URL] Constructed from JS (method 3): {info['url']}")
                            except Exception as js_err:
                                log.debug(f"JS extraction failed: {js_err}")
                                
                    except Exception as e:
                        log.warning(f"[URL] epBidMasterId extraction failed for {info.get('reference')}: {e}")
                
                if not info.get("url"):
                    log.warning(f"[URL] No URL found for tender {info.get('reference')} - will be captured via click")
                
            except Exception as e:
                log.debug(f"Error extracting URL: {e}")
            
            # Generate reference if not found
            if info.get("title") and not info.get("reference"):
                info["reference"] = f"TUNEPS-{hash(info['title']) % 100000:05d}"
            
            # Set default title if missing
            if info.get("reference") and not info.get("title"):
                info["title"] = "Sans titre"
            
        except Exception as e:
            log.debug(f"Error extracting row: {e}")
        
        return info
    
    def _parse_from_raw_content(self, info: Dict, raw_content: str) -> Dict:
        """
        Parse additional fields from raw_content when cell extraction fails.
        
        Expected format in raw_content:
        [reference] [organization] [pub_date] [title...] [deadline] [time] info
        Example: 20260100711 Institut Salah Azaïez 21/01/2026 تعيين مكتب خبرة... 26/02/2026 10:00 info
        """
        try:
            # Extract all dates from raw_content
            date_pattern = r'(\d{2}[/-]\d{2}[/-]\d{4})'
            dates = re.findall(date_pattern, raw_content)
            
            if dates:
                # First date is usually publication_date
                if "publication_date" not in info and len(dates) >= 1:
                    info["publication_date"] = parse_french_date(dates[0])
                
                # Second date (if exists) is usually deadline
                if "deadline" not in info and len(dates) >= 2:
                    info["deadline"] = parse_french_date(dates[1])
            
            # Extract reference (8+ digit number at start)
            if "reference" not in info:
                ref_match = re.search(r'^(\d{8,})', raw_content)
                if ref_match:
                    info["reference"] = ref_match.group(1)
            
            # Extract organization (text between reference and first date)
            if "organization" not in info and info.get("reference"):
                ref = info["reference"]
                ref_idx = raw_content.find(ref)
                if ref_idx >= 0:
                    # Text after reference until first date
                    after_ref = raw_content[ref_idx + len(ref):].strip()
                    first_date_match = re.search(r'\d{2}[/-]\d{2}[/-]\d{4}', after_ref)
                    if first_date_match:
                        org_text = after_ref[:first_date_match.start()].strip()
                        if len(org_text) > 5:
                            info["organization"] = org_text[:300]
            
            # Extract title (text between first and second date, or longest line)
            if "title" not in info or info.get("title") == "Sans titre":
                if len(dates) >= 2:
                    # Text between first and second date
                    first_date = dates[0]
                    second_date = dates[1]
                    idx1 = raw_content.find(first_date)
                    idx2 = raw_content.find(second_date)
                    if idx1 >= 0 and idx2 > idx1:
                        title_text = raw_content[idx1 + len(first_date):idx2].strip()
                        if len(title_text) > 10:
                            info["title"] = title_text[:500]
                
                # Fallback: look for longest line
                if "title" not in info:
                    lines = raw_content.split("\n")
                    for line in lines:
                        line = line.strip()
                        if len(line) > 30 and not re.match(r'^\d+$', line):
                            info["title"] = line[:500]
                            break
            
        except Exception as e:
            log.debug(f"Error parsing raw_content: {e}")
        
        return info
    
    def _extract_from_page_source(self) -> List[Dict[str, str]]:
        """Fallback: extract tender data from page source using regex."""
        tenders = []
        try:
            source = self.driver.page_source
            
            # Look for consultation/tender patterns in the HTML
            # This is a fallback for when DOM selectors don't work
            patterns = [
                r'"reference":\s*"([^"]+)"',
                r'"objet":\s*"([^"]+)"',
                r'"titre":\s*"([^"]+)"',
            ]
            
            refs = re.findall(patterns[0], source)
            titles = re.findall(patterns[1], source) or re.findall(patterns[2], source)
            
            for i, ref in enumerate(refs[:50]):  # Limit to 50 per page
                tender = {
                    "reference": ref,
                    "title": titles[i] if i < len(titles) else f"Consultation {ref}",
                }
                tenders.append(tender)
                
        except Exception as e:
            log.debug(f"Regex extraction failed: {e}")
        
        return tenders
    
    def scrape_detail_page(self, url: str) -> Dict[str, Any]:
        """
        Navigate to tender detail page and extract additional fields using DOM.
        
        Extracts:
        - category: "Type" field (e.g., "Appel d'offres national")
        - subcategory: "Type de commande" (e.g., "Fournitures de bureau")
        - opening_date: "Date heure ouverture offres"
        - region: "Lieu douverture offres" (e.g., "SFAX")
        - documents_required: List of cahier des charges documents
        """
        detail_info = {}
        
        try:
            log.info(f"Scraping detail page: {url}")
            
            # Navigate to detail page with retry logic
            max_retries = 2
            page_loaded = False
            
            for attempt in range(max_retries):
                try:
                    self.driver.get(url)
                    time.sleep(1.5)  # Wait for Angular to start rendering
                    
                    # Wait for table content to appear (increased timeout)
                    WebDriverWait(self.driver, 10).until(
                        EC.presence_of_element_located((By.CSS_SELECTOR, "table, .mat-card, [class*='info'], tr, td"))
                    )
                    page_loaded = True
                    break
                except TimeoutException:
                    if attempt < max_retries - 1:
                        log.warning(f"Detail page attempt {attempt+1} timed out, retrying...")
                        time.sleep(1)
                    continue
            
            if not page_loaded:
                log.warning(f"Detail page did not load properly: {url}")
                return detail_info
            
            # Field mapping: (label text to search, db field name)
            field_mappings = [
                # Existing fields
                ("Type", "category"),
                ("Type de commande", "subcategory"),
                ("Date heure ouverture offres", "opening_date_str"),
                ("Dernier délai réception offres", "deadline_str"),
                ("Lieu douverture offres", "region"),
                
                # NEW FIELDS for profile matching
                ("Mode passation", "mode_passation"),
                ("Source financement", "source_financement"),
                ("Nature prix", "nature_prix"),
                ("Marché cadre", "marche_cadre_str"),  # Will parse to boolean
                ("Possibilité groupement", "possibilite_groupement_str"),  # Will parse to boolean
                ("Durée validité offre", "duree_validite_str"),  # Will parse to int
                ("Méthodologie evaluation", "methodologie_evaluation"),
                ("Prix cahier charges", "prix_cahier_charges_str"),  # Will parse to float
                ("Type cautionnement provisoire", "type_cautionnement"),
                ("Responsable", "responsable"),
                ("Adresse réception offres", "adresse_reception"),
                ("Date heure commencement envoi offres", "submission_start_date_str"),
            ]
            
            # Extract using DOM - find table rows with label-value pairs
            try:
                rows = self.driver.find_elements(By.CSS_SELECTOR, "tr")
                for row in rows:
                    try:
                        cells = row.find_elements(By.TAG_NAME, "td")
                        if len(cells) >= 2:
                            label = cells[0].text.strip()
                            value = cells[1].text.strip()
                            
                            # Check against our field mappings
                            for search_label, field_name in field_mappings:
                                # Exact match for "Type" to avoid matching "Type de commande"
                                if search_label == "Type" and label == "Type":
                                    if value and value != '-' and len(value) < 200:
                                        detail_info[field_name] = value
                                        log.debug(f"Extracted {field_name}: {value}")
                                elif search_label != "Type" and search_label in label:
                                    if value and value != '-' and len(value) < 500:
                                        detail_info[field_name] = value
                                        log.debug(f"Extracted {field_name}: {value}")
                    except Exception:
                        continue
            except Exception as e:
                log.debug(f"Table extraction failed: {e}")
            
            # Parse opening_date if found (with time)
            if detail_info.get('opening_date_str'):
                date_str = detail_info.pop('opening_date_str')
                # Format: "11/02/2026 13:00" - parse with time
                datetime_match = re.search(r'(\d{2}/\d{2}/\d{4}\s+\d{2}:\d{2})', date_str)
                if datetime_match:
                    detail_info['opening_date'] = parse_french_date(datetime_match.group(1), include_time=True)
                else:
                    # Fallback to date only
                    date_match = re.search(r'(\d{2}/\d{2}/\d{4})', date_str)
                    if date_match:
                        detail_info['opening_date'] = parse_french_date(date_match.group(1))
            
            # Parse deadline if found (with time)
            if detail_info.get('deadline_str'):
                date_str = detail_info.pop('deadline_str')
                # Format: "11/02/2026 12:00" - parse with time
                datetime_match = re.search(r'(\d{2}/\d{2}/\d{4}\s+\d{2}:\d{2})', date_str)
                if datetime_match:
                    detail_info['deadline'] = parse_french_date(datetime_match.group(1), include_time=True)
                else:
                    # Fallback to date only
                    date_match = re.search(r'(\d{2}/\d{2}/\d{4})', date_str)
                    if date_match:
                        detail_info['deadline'] = parse_french_date(date_match.group(1))
            
            # Parse submission_start_date if found (with time)
            if detail_info.get('submission_start_date_str'):
                date_str = detail_info.pop('submission_start_date_str')
                datetime_match = re.search(r'(\d{2}/\d{2}/\d{4}\s+\d{2}:\d{2})', date_str)
                if datetime_match:
                    detail_info['submission_start_date'] = parse_french_date(datetime_match.group(1), include_time=True)
                else:
                    date_match = re.search(r'(\d{2}/\d{2}/\d{4})', date_str)
                    if date_match:
                        detail_info['submission_start_date'] = parse_french_date(date_match.group(1))
            
            # Parse boolean fields (Oui/Non)
            if detail_info.get('marche_cadre_str'):
                val = detail_info.pop('marche_cadre_str').lower()
                detail_info['marche_cadre'] = val in ['oui', 'yes', 'true', '1']
            
            if detail_info.get('possibilite_groupement_str'):
                val = detail_info.pop('possibilite_groupement_str').lower()
                detail_info['possibilite_groupement'] = val in ['oui', 'yes', 'true', '1']
            
            # Parse integer field (duree_validite)
            if detail_info.get('duree_validite_str'):
                val = detail_info.pop('duree_validite_str')
                try:
                    # Extract digits only
                    digits = re.search(r'(\d+)', val)
                    if digits:
                        detail_info['duree_validite'] = int(digits.group(1))
                except (ValueError, TypeError):
                    pass
            
            # Parse float field (prix_cahier_charges)
            if detail_info.get('prix_cahier_charges_str'):
                val = detail_info.pop('prix_cahier_charges_str')
                try:
                    # Handle comma as decimal separator
                    val = val.replace(',', '.').replace(' ', '')
                    digits = re.search(r'([\d.]+)', val)
                    if digits:
                        detail_info['prix_cahier_charges'] = float(digits.group(1))
                except (ValueError, TypeError):
                    pass
            
            # Extract classification_produit from "Informations par lot ou article" table
            # This captures the "Objet" column which describes what the tender is for
            try:
                tables = self.driver.find_elements(By.CSS_SELECTOR, "table")
                for table in tables:
                    try:
                        # Check if this is the "Informations par lot ou article" table
                        # by looking at the table headers or preceding elements
                        table_html = table.get_attribute("outerHTML").lower()
                        headers = table.find_elements(By.CSS_SELECTOR, "th, .mat-header-cell")
                        header_texts = [h.text.lower() for h in headers]
                        
                        # Look for "lot" and "objet" in headers
                        if any('lot' in h or 'article' in h for h in header_texts) and any('objet' in h for h in header_texts):
                            log.debug(f"Found 'Informations par lot ou article' table")
                            
                            # Find the "Objet" column index
                            objet_idx = -1
                            for idx, h in enumerate(header_texts):
                                if 'objet' in h:
                                    objet_idx = idx
                                    break
                            
                            if objet_idx >= 0:
                                # Get all data rows
                                rows = table.find_elements(By.CSS_SELECTOR, "tr:not(:first-child), tbody tr")
                                objet_values = []
                                for row in rows:
                                    cells = row.find_elements(By.CSS_SELECTOR, "td, .mat-cell")
                                    if len(cells) > objet_idx:
                                        objet_text = cells[objet_idx].text.strip()
                                        if objet_text and len(objet_text) > 3:
                                            objet_values.append(objet_text)
                                
                                if objet_values:
                                    detail_info['classification_produit'] = ', '.join(objet_values)
                                    log.info(f"Extracted classification_produit (Objet): {detail_info['classification_produit'][:100]}...")
                                    break
                    except Exception as e:
                        log.debug(f"Error processing table for classification_produit: {e}")
                        continue
            except Exception as e:
                log.debug(f"classification_produit extraction failed: {e}")
            
            # Try to extract documents from "Cahier des charges" section
            # TUNEPS uses Angular click handlers, not direct hrefs
            # Support multiple document formats: .pdf, .doc, .docx, .xls, .xlsx
            doc_extensions = ['.pdf', '.doc', '.docx', '.xls', '.xlsx']
            try:
                document_names = []
                
                # Find the "Cahier des charges" table by looking for the header
                tables = self.driver.find_elements(By.CSS_SELECTOR, "table")
                for table in tables:
                    try:
                        # Check if table header contains "Cahier" or "document"
                        headers = table.find_elements(By.CSS_SELECTOR, "th, .mat-header-cell")
                        table_text = ' '.join([h.text.lower() for h in headers])
                        
                        if 'cahier' in table_text or 'document' in table_text or 'nom' in table_text:
                            # This is likely the documents table
                            # Find the "Nom du document" column index
                            header_texts = [h.text.lower() for h in headers]
                            nom_doc_idx = -1
                            for idx, h in enumerate(header_texts):
                                if 'nom' in h and 'document' in h:
                                    nom_doc_idx = idx
                                    break
                            
                            # Find all rows (excluding header)
                            rows = table.find_elements(By.CSS_SELECTOR, "tr, .mat-row")
                            for row in rows:
                                cells = row.find_elements(By.CSS_SELECTOR, "td, .mat-cell")
                                
                                # If we found the "Nom du document" column, use it directly
                                if nom_doc_idx >= 0 and len(cells) > nom_doc_idx:
                                    text = cells[nom_doc_idx].text.strip()
                                    if text and any(ext in text.lower() for ext in doc_extensions):
                                        if text not in document_names:
                                            document_names.append(text)
                                            log.debug(f"Found document name: {text}")
                                else:
                                    # Fallback: check all cells for document filenames
                                    for cell in cells:
                                        text = cell.text.strip()
                                        if text and any(ext in text.lower() for ext in doc_extensions):
                                            if text not in document_names:
                                                document_names.append(text)
                                                log.debug(f"Found document name: {text}")
                    except Exception:
                        continue
                
                # Also look for any cell anywhere on the page containing document files
                if not document_names:
                    all_cells = self.driver.find_elements(By.CSS_SELECTOR, "td, .mat-cell")
                    for cell in all_cells:
                        text = cell.text.strip()
                        if text and any(ext in text.lower() for ext in doc_extensions):
                            if text not in document_names:
                                document_names.append(text)
                
                # Store document names (these are identifiers, not URLs)
                # Note: TUNEPS requires authentication to download, URLs are constructed dynamically
                if document_names:
                    detail_info['documents_required'] = ', '.join(document_names)
                    log.info(f"Found {len(document_names)} document(s): {document_names}")
                    
            except Exception as e:
                log.debug(f"Document extraction failed: {e}")
            
            # Extract "Informations par lot ou article" section
            # This contains per-lot cautionnement provisoire amounts
            try:
                lots = []
                
                # Find the lot information table
                tables = self.driver.find_elements(By.CSS_SELECTOR, "table")
                for table in tables:
                    try:
                        # Check if table header contains "lot" or "article" or "cautionnement"
                        headers = table.find_elements(By.CSS_SELECTOR, "th, .mat-header-cell")
                        header_texts_lower = [h.text.lower() for h in headers]
                        header_text_combined = ' '.join(header_texts_lower)
                        
                        if ('lot' in header_text_combined or 'article' in header_text_combined) and 'cautionnement' in header_text_combined:
                            log.info(f"Found lot information table with headers: {[h.text for h in headers]}")
                            
                            # Map column indices
                            col_indices = {
                                'lot_number': -1,
                                'objet': -1,
                                'type_evaluation': -1,
                                'type_cautionnement': -1,
                                'cautionnement_amount': -1
                            }
                            
                            for idx, h_text in enumerate(header_texts_lower):
                                if 'n°' in h_text or 'lot' in h_text or 'article' in h_text:
                                    if col_indices['lot_number'] < 0:
                                        col_indices['lot_number'] = idx
                                if 'objet' in h_text:
                                    col_indices['objet'] = idx
                                if 'evaluation' in h_text:
                                    col_indices['type_evaluation'] = idx
                                if 'type' in h_text and 'cautionnement' in h_text:
                                    col_indices['type_cautionnement'] = idx
                                if 'cautionnement' in h_text and 'provisoire' in h_text:
                                    col_indices['cautionnement_amount'] = idx
                                elif 'cautionnement' in h_text and col_indices['cautionnement_amount'] < 0:
                                    col_indices['cautionnement_amount'] = idx
                            
                            # Get all data rows
                            rows = table.find_elements(By.CSS_SELECTOR, "tbody tr, tr:not(:first-child)")
                            for row in rows:
                                cells = row.find_elements(By.CSS_SELECTOR, "td, .mat-cell")
                                if len(cells) >= 3:
                                    lot_info = {}
                                    
                                    # Extract lot number
                                    if col_indices['lot_number'] >= 0 and col_indices['lot_number'] < len(cells):
                                        try:
                                            lot_info['lot_number'] = int(cells[col_indices['lot_number']].text.strip())
                                        except ValueError:
                                            lot_info['lot_number'] = None
                                    
                                    # Extract objet
                                    if col_indices['objet'] >= 0 and col_indices['objet'] < len(cells):
                                        lot_info['objet'] = cells[col_indices['objet']].text.strip()
                                    
                                    # Extract type_evaluation
                                    if col_indices['type_evaluation'] >= 0 and col_indices['type_evaluation'] < len(cells):
                                        lot_info['type_evaluation'] = cells[col_indices['type_evaluation']].text.strip()
                                    
                                    # Extract type_cautionnement
                                    if col_indices['type_cautionnement'] >= 0 and col_indices['type_cautionnement'] < len(cells):
                                        lot_info['type_cautionnement'] = cells[col_indices['type_cautionnement']].text.strip()
                                    
                                    # Extract cautionnement amount
                                    if col_indices['cautionnement_amount'] >= 0 and col_indices['cautionnement_amount'] < len(cells):
                                        amount_text = cells[col_indices['cautionnement_amount']].text.strip()
                                        # Parse amount like "1,000,000 TND" or "1 000 000 TND"
                                        try:
                                            # Remove spaces and commas, extract number
                                            amount_clean = re.sub(r'[^\d.,]', '', amount_text.replace(' ', ''))
                                            amount_clean = amount_clean.replace(',', '')
                                            if amount_clean:
                                                lot_info['cautionnement_amount'] = float(amount_clean)
                                                # Extract currency
                                                if 'TND' in amount_text.upper():
                                                    lot_info['cautionnement_currency'] = 'TND'
                                                elif 'EUR' in amount_text.upper():
                                                    lot_info['cautionnement_currency'] = 'EUR'
                                                elif 'USD' in amount_text.upper():
                                                    lot_info['cautionnement_currency'] = 'USD'
                                                else:
                                                    lot_info['cautionnement_currency'] = 'TND'
                                        except ValueError:
                                            pass
                                    
                                    if lot_info:
                                        lots.append(lot_info)
                            
                            if lots:
                                break
                    except Exception as e:
                        log.debug(f"Error processing lot table: {e}")
                        continue
                
                if lots:
                    detail_info['lots'] = lots
                    detail_info['nombre_lots'] = len(lots)
                    
                    # Calculate total cautionnement
                    total = sum(lot.get('cautionnement_amount', 0) or 0 for lot in lots)
                    if total > 0:
                        detail_info['total_cautionnement'] = total
                        detail_info['total_cautionnement_currency'] = lots[0].get('cautionnement_currency', 'TND')
                    
                    log.info(f"Extracted {len(lots)} lot(s) with total cautionnement: {total}")
                
            except Exception as e:
                log.debug(f"Lot information extraction failed: {e}")
            
            log.info(f"Extracted from detail page: {list(detail_info.keys())}")
            
        except Exception as e:
            log.error(f"Error scraping detail page {url}: {e}")
        
        return detail_info
    
    def has_next_page(self) -> bool:
        """Check if there's a next page."""
        selectors = [
            # Angular Material paginator
            (By.CSS_SELECTOR, "button.mat-paginator-navigation-next:not([disabled])"),
            (By.CSS_SELECTOR, ".mat-paginator-navigation-next:not([disabled])"),
            # Standard pagination
            (By.CSS_SELECTOR, ".pagination .page-item:not(.disabled) .page-link[aria-label='Next']"),
            (By.CSS_SELECTOR, ".pagination-next:not(.disabled)"),
            (By.CSS_SELECTOR, "a.page-link[rel='next']"),
            # Buttons with text
            (By.XPATH, "//button[contains(text(), 'Suivant') and not(@disabled)]"),
            (By.XPATH, "//a[contains(text(), 'Suivant')]"),
            (By.XPATH, "//button[contains(text(), '>')]"),
            # Icon-based
            (By.CSS_SELECTOR, "button[aria-label='Next page']:not([disabled])"),
            (By.CSS_SELECTOR, "[class*='next']:not([disabled])"),
            # Page numbers - check if there are more pages
            (By.CSS_SELECTOR, ".pagination .page-item"),
        ]
        
        for by, selector in selectors:
            try:
                elements = self.driver.find_elements(by, selector)
                for element in elements:
                    if element.is_displayed() and element.is_enabled():
                        log.info(f"Next page detected with selector: {selector}")
                        return True
            except Exception:
                continue
        
        # Check for page numbers
        try:
            page_numbers = self.driver.find_elements(By.CSS_SELECTOR, ".pagination .page-link, .mat-paginator-range-label")
            for pn in page_numbers:
                text = pn.text
                if "/" in text:  # Format: "1 / 100"
                    parts = text.split("/")
                    if len(parts) == 2:
                        current = int(re.search(r'\d+', parts[0]).group())
                        total = int(re.search(r'\d+', parts[1]).group())
                        if current < total:
                            log.info(f"Page {current} of {total} - more pages available")
                            return True
        except Exception:
            pass
        
        log.info("No more pages detected")
        return False
    
    def go_to_next_page(self) -> bool:
        """Navigate to the next page with improved scroll and click handling."""
        self.current_page += 1
        
        selectors = [
            # Angular Material - primary selector for TUNEPS
            (By.CSS_SELECTOR, "button.mat-paginator-navigation-next"),
            (By.CSS_SELECTOR, ".mat-paginator-navigation-next"),
            # Standard
            (By.CSS_SELECTOR, ".pagination .page-link[aria-label='Next']"),
            (By.CSS_SELECTOR, ".pagination-next a"),
            (By.XPATH, "//button[contains(text(), 'Suivant')]"),
            (By.XPATH, "//a[contains(text(), 'Suivant')]"),
            (By.XPATH, "//button[contains(text(), '>')]"),
            (By.CSS_SELECTOR, "button[aria-label='Next page']"),
        ]
        
        for by, selector in selectors:
            try:
                # First, try to find the element
                elements = self.driver.find_elements(by, selector)
                if not elements:
                    continue
                    
                element = elements[0]
                
                # Check if element is displayed and enabled
                if not element.is_displayed() or not element.is_enabled():
                    continue
                
                # Scroll the element into view using JavaScript
                self.driver.execute_script(
                    "arguments[0].scrollIntoView({behavior: 'smooth', block: 'center'});", 
                    element
                )
                time.sleep(0.5)  # Wait for scroll to complete
                
                # Try standard click first
                try:
                    WebDriverWait(self.driver, 1).until(
                        EC.element_to_be_clickable((by, selector))
                    )
                    element.click()
                except Exception:
                    # Fallback: JavaScript click
                    log.debug(f"Standard click failed, trying JavaScript click")
                    self.driver.execute_script("arguments[0].click();", element)
                
                # Wait for page to load
                time.sleep(SCRAPE_DELAY_SECONDS)
                
                # Wait for table to be present (Angular table reload)
                try:
                    WebDriverWait(self.driver, 3).until(
                        EC.presence_of_element_located((By.CSS_SELECTOR, ".mat-row"))
                    )
                except Exception:
                    pass  # Continue anyway
                
                log.info(f"Navigated to page {self.current_page + 1}")
                return True
                
            except Exception as e:
                log.debug(f"Selector {selector} failed: {e}")
                continue
        
        log.warning("Could not navigate to next page")
        return False


def reparse_existing_tenders(db: Session) -> Dict[str, int]:
    """
    Re-parse existing tenders from their raw_content to populate missing fields.
    This is useful to fix already scraped data that has NULL fields.
    
    Returns:
        Dict with stats: {"total", "updated", "skipped", "errors"}
    """
    stats = {"total": 0, "updated": 0, "skipped": 0, "errors": 0}
    
    # Get all tenders with raw_content but missing key fields
    tenders = db.query(Tender).filter(
        Tender.raw_content.isnot(None),
        Tender.raw_content != ""
    ).all()
    
    stats["total"] = len(tenders)
    log.info(f"Re-parsing {len(tenders)} tenders from raw_content...")
    
    for tender in tenders:
        try:
            raw_content = tender.raw_content
            if not raw_content:
                stats["skipped"] += 1
                continue
            
            updated = False
            
            # Parse dates from raw_content
            date_pattern = r'(\d{2}[/-]\d{2}[/-]\d{4})'
            dates = re.findall(date_pattern, raw_content)
            
            if dates:
                # First date = publication_date
                if not tender.publication_date and len(dates) >= 1:
                    tender.publication_date = parse_french_date(dates[0])
                    if tender.publication_date:
                        updated = True
                
                # Second date = deadline
                if not tender.deadline and len(dates) >= 2:
                    tender.deadline = parse_french_date(dates[1])
                    if tender.deadline:
                        updated = True
            
            # Parse organization if missing
            if not tender.organization and tender.reference:
                ref = tender.reference
                ref_idx = raw_content.find(ref)
                if ref_idx >= 0:
                    after_ref = raw_content[ref_idx + len(ref):].strip()
                    first_date_match = re.search(r'\d{2}[/-]\d{2}[/-]\d{4}', after_ref)
                    if first_date_match:
                        org_text = after_ref[:first_date_match.start()].strip()
                        if len(org_text) > 5:
                            tender.organization = org_text[:300]
                            updated = True
            
            # Parse title if missing or "Sans titre"
            if (not tender.title or tender.title == "Sans titre") and len(dates) >= 2:
                first_date = dates[0]
                second_date = dates[1]
                idx1 = raw_content.find(first_date)
                idx2 = raw_content.find(second_date)
                if idx1 >= 0 and idx2 > idx1:
                    title_text = raw_content[idx1 + len(first_date):idx2].strip()
                    if len(title_text) > 10:
                        tender.title = title_text[:500]
                        updated = True
            
            if updated:
                db.commit()
                stats["updated"] += 1
            else:
                stats["skipped"] += 1
                
        except Exception as e:
            log.error(f"Error re-parsing tender {tender.reference}: {e}")
            stats["errors"] += 1
            db.rollback()
    
    log.info(f"Re-parsing complete: {stats}")
    return stats


def _index_new_tenders(db: Session) -> int:
    """Index all non-indexed tenders into Qdrant."""
    from .rag_service import TunepsRAGService
    
    rag_service = TunepsRAGService()
    stats = rag_service.index_all_tenders(db, force_reindex=False)
    log.info(f"Auto-indexed {stats['indexed']} new tenders into Qdrant")
    return stats['indexed']


def run_full_scrape(db: Session, max_pages: int = None) -> Dict[str, Any]:
    """
    Run a full scraping session with automatic indexing.
    If max_pages is None or 0, scrapes ALL pages until no more are available.
    """
    # max_pages = None means unlimited
    
    scrape_log = ScrapingLog(started_at=datetime.utcnow(), status="running")
    db.add(scrape_log)
    db.commit()
    
    stats = {
        "pages_scraped": 0,
        "tenders_found": 0,
        "tenders_new": 0,
        "tenders_updated": 0,
        "tenders_indexed": 0,
        "errors": []
    }
    
    try:
        with TunepsScraper() as scraper:
            if not scraper.navigate_to_tenders():
                raise Exception("Could not navigate to tender listings")
            
            page_num = 0
            consecutive_empty = 0  # Track empty pages
            
            # If max_pages is None or 0, scrape all pages
            while max_pages is None or max_pages == 0 or page_num < max_pages:
                page_num += 1
                log.info(f"Scraping page {page_num}/{max_pages}...")
                
                tender_list = scraper.extract_tender_list()
                
                if not tender_list:
                    consecutive_empty += 1
                    if consecutive_empty >= 2:
                        log.info(f"2 consecutive empty pages, stopping")
                        break
                else:
                    consecutive_empty = 0
                
                stats["tenders_found"] += len(tender_list)
                
                for tender_info in tender_list:
                    try:
                        reference = tender_info.get("reference")
                        title = tender_info.get("title", "")
                        
                        if not reference and not title:
                            continue
                        
                        # Generate reference if missing
                        if not reference:
                            reference = f"TUNEPS-{hash(title) % 100000:05d}"
                            tender_info["reference"] = reference
                        
                        existing = db.query(Tender).filter(Tender.reference == reference).first()
                        
                        if existing:
                            # Skip if already indexed (to save OpenAI costs)
                            if existing.indexed:
                                log.info(f"Skipping already indexed tender: {reference}")
                                continue
                            
                            # Update existing tender (not indexed yet)
                            for key, value in tender_info.items():
                                if value and hasattr(existing, key):
                                    setattr(existing, key, value)
                            stats["tenders_updated"] += 1
                        else:
                            # For new tenders, scrape detail page to get additional fields
                            detail_info = {}
                            if tender_info.get("url"):
                                try:
                                    # Save current URL to return after detail page
                                    current_url = scraper.driver.current_url
                                    detail_info = scraper.scrape_detail_page(tender_info["url"])
                                    # Return to list page
                                    scraper.driver.get(current_url)
                                    time.sleep(1)  # Reduced wait time
                                except Exception as e:
                                    log.warning(f"Could not scrape detail page: {e}")
                            
                            # Determine status based on deadline
                            deadline = detail_info.get("deadline") or tender_info.get("deadline")
                            from datetime import datetime
                            if deadline and deadline < datetime.now():
                                status = "closed"
                            else:
                                status = "active"
                            
                            new_tender = Tender(
                                reference=reference,
                                title=title or "Sans titre",
                                organization=tender_info.get("organization", ""),
                                publication_date=tender_info.get("publication_date"),
                                deadline=deadline,
                                opening_date=detail_info.get("opening_date") or tender_info.get("opening_date"),
                                submission_start_date=detail_info.get("submission_start_date"),
                                category=detail_info.get("category", ""),
                                subcategory=detail_info.get("subcategory", ""),
                                region=detail_info.get("region", ""),
                                documents_required=detail_info.get("documents_required", ""),
                                url=tender_info.get("url", ""),
                                raw_content=tender_info.get("raw_content", ""),
                                status=status,  # Dynamic status based on deadline
                                # NEW FIELDS
                                mode_passation=detail_info.get("mode_passation", ""),
                                source_financement=detail_info.get("source_financement", ""),
                                nature_prix=detail_info.get("nature_prix", ""),
                                marche_cadre=detail_info.get("marche_cadre"),
                                possibilite_groupement=detail_info.get("possibilite_groupement"),
                                duree_validite=detail_info.get("duree_validite"),
                                methodologie_evaluation=detail_info.get("methodologie_evaluation", ""),
                                prix_cahier_charges=detail_info.get("prix_cahier_charges"),
                                type_cautionnement=detail_info.get("type_cautionnement", ""),
                                responsable=detail_info.get("responsable", ""),
                                adresse_reception=detail_info.get("adresse_reception", ""),
                                classification_produit=detail_info.get("classification_produit", ""),
                                # NEW: Lot and cautionnement summary
                                total_cautionnement=detail_info.get("total_cautionnement"),
                                total_cautionnement_currency=detail_info.get("total_cautionnement_currency", "TND"),
                                nombre_lots=detail_info.get("nombre_lots"),
                            )
                            db.add(new_tender)
                            db.flush()  # Get the tender reference before adding lots
                            
                            # Save lot information if available
                            if detail_info.get("lots"):
                                for lot_data in detail_info["lots"]:
                                    lot = TenderLot(
                                        tender_reference=reference,
                                        lot_number=lot_data.get("lot_number"),
                                        objet=lot_data.get("objet", ""),
                                        type_evaluation=lot_data.get("type_evaluation", ""),
                                        type_cautionnement=lot_data.get("type_cautionnement", ""),
                                        cautionnement_amount=lot_data.get("cautionnement_amount"),
                                        cautionnement_currency=lot_data.get("cautionnement_currency", "TND"),
                                    )
                                    db.add(lot)
                                log.info(f"Saved {len(detail_info['lots'])} lot(s) for tender {reference}")
                            
                            stats["tenders_new"] += 1
                        
                        db.commit()
                    except Exception as e:
                        log.error(f"Error processing tender: {e}")
                        stats["errors"].append(str(e))
                        db.rollback()
                
                stats["pages_scraped"] = page_num
                
                # Check for next page
                if not scraper.has_next_page():
                    log.info("No more pages available")
                    break
                    
                if not scraper.go_to_next_page():
                    log.info("Could not navigate to next page")
                    break
                
                time.sleep(SCRAPE_DELAY_SECONDS)
        
        # AUTO-INDEX into Qdrant
        if stats["tenders_new"] > 0 or stats["tenders_updated"] > 0:
            log.info("Starting automatic indexing...")
            stats["tenders_indexed"] = _index_new_tenders(db)
        
        scrape_log.status = "completed"
        scrape_log.completed_at = datetime.utcnow()
        scrape_log.pages_scraped = stats["pages_scraped"]
        scrape_log.tenders_found = stats["tenders_found"]
        scrape_log.tenders_new = stats["tenders_new"]
        scrape_log.tenders_updated = stats["tenders_updated"]
        db.commit()
        
        log.info(f"Scraping + indexing completed: {stats}")
        
    except Exception as e:
        log.error(f"Scraping failed: {e}")
        scrape_log.status = "failed"
        scrape_log.error_message = str(e)
        scrape_log.completed_at = datetime.utcnow()
        db.commit()
        stats["errors"].append(str(e))
    
    return stats
