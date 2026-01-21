# ai/src/agents/insight_agent/services/html_formatter.py
import re
from typing import List, Dict, Tuple

from ..utils.logger import log


class HTMLFormatter:
    """Formats analysis text and charts into HTML report content."""

    # Map charts to report sections
    CHART_MAP = {
        "Competitive": ["Funding Comparison", "Revenue Comparison", "Market Share"],
        "Player": ["Valuation Comparison"],
        "Overview": ["Market Evolution", "Regional Analysis"],
        "Technology": ["Market Evolution"],
        "Trends": ["Market Evolution", "Regional Analysis"],
        "Future": ["Market Evolution"],
        "Strategic Recommendations": ["Valuation Comparison"],
        "Introduction": ["Market Evolution"]
    }

    @classmethod
    def format_to_html(cls, text: str, chart_files: List[Tuple[str, str, str]]) -> str:
        """Convert analysis text to HTML with embedded charts."""
        html_parts = []
        
        # Split by [SECTION: Section Name] marker
        sections_raw = re.split(r'\[SECTION:\s*(.*?)\]', text)
        
        # Create dictionary of available charts
        chart_dict = {title: (fname, insight) for title, fname, insight in chart_files}

        start_idx = 1 if len(sections_raw) > 1 else 0
        
        for i in range(start_idx, len(sections_raw), 2):
            if i + 1 >= len(sections_raw):
                break
            
            header = sections_raw[i].strip()
            content = sections_raw[i+1].strip()
            
            # Clean header
            header = re.sub(r'[#\*]', '', header).strip()
            
            html_parts.append(f'<div class="section"><h2>{header}</h2><div class="content">')
            
            # Format content
            content_html = content.replace("\n\n", "<p>").replace("\n", "<br>")
            content_html = re.sub(r'#+\s*(.*?)(<br>|$)', r'<h3>\1</h3>', content_html)
            content_html = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', content_html)

            # Handle lists
            if "- " in content_html or re.search(r'\d+\. ', content_html):
                content_html = cls._format_lists(content_html)

            html_parts.append(content_html)

            # Inject charts based on section
            for key, titles in cls.CHART_MAP.items():
                if key.lower() in header.lower():
                    html_parts.append('<div class="grid-container">')
                    for t in titles:
                        if t in chart_dict:
                            fname_or_b64, insight = chart_dict[t]
                            html_parts.append(f'''
                            <div class="chart-card">
                                <h3>{t}</h3>
                                <img src="{fname_or_b64}" alt="{t}" style="max-width:100%; height:auto;">
                                <div style="margin-top:15px; padding:15px; background:#f1f5f9; border-radius:8px; border-left: 4px solid #3b82f6;">
                                    {insight}
                                </div>
                            </div>
                            ''')
                            del chart_dict[t]
                    html_parts.append('</div>')

            html_parts.append('</div></div>')

        # Append remaining charts
        if chart_dict:
            html_parts.append('<div class="section"><h2>Data Gallery</h2><div class="grid-container">')
            for t, (fname_or_b64, insight) in chart_dict.items():
                html_parts.append(f'''
                <div class="chart-card">
                    <h3>{t}</h3>
                    <img src="{fname_or_b64}" alt="{t}" style="max-width:100%; height:auto;">
                    <div style="margin-top:15px; padding:15px; background:#f1f5f9; border-radius:8px; border-left: 4px solid #3b82f6;">
                        {insight}
                    </div>
                </div>
                ''')
            html_parts.append('</div></div>')

        log.debug(f"Formatted {len(sections_raw)//2} sections into HTML")
        return "\n".join(html_parts)

    @classmethod
    def _format_lists(cls, content_html: str) -> str:
        """Format bullet and numbered lists in HTML."""
        lines = content_html.split("<br>")
        new_lines = []
        in_bullet_list = False
        in_numbered_list = False
        
        for j, line in enumerate(lines):
            clean_line = line.strip()
            if clean_line.startswith("-"):
                if in_numbered_list:
                    new_lines.append("</ol>")
                    in_numbered_list = False
                if not in_bullet_list:
                    new_lines.append("<ul>")
                    in_bullet_list = True
                new_lines.append(f"<li>{clean_line[1:].strip()}</li>")
            elif re.match(r'^\d+\.\s', clean_line):
                if in_bullet_list:
                    new_lines.append("</ul>")
                    in_bullet_list = False
                if not in_numbered_list:
                    new_lines.append("<ol>")
                    in_numbered_list = True
                match = re.match(r'^\d+\.\s+(.*)', clean_line)
                item_content = match.group(1) if match else clean_line
                new_lines.append(f"<li>{item_content}</li>")
            else:
                if in_bullet_list:
                    new_lines.append("</ul>")
                    in_bullet_list = False
                if in_numbered_list:
                    new_lines.append("</ol>")
                    in_numbered_list = False
                new_lines.append(line)
                if j < len(lines) - 1:
                    new_lines.append("<br>")
                    
        if in_bullet_list:
            new_lines.append("</ul>")
        if in_numbered_list:
            new_lines.append("</ol>")
        
        return "".join(new_lines)

    @classmethod
    def generate_metrics_html(cls, extracted: Dict) -> str:
        """Generate HTML for market metrics cards."""
        metrics_html = ""
        mm = extracted.get("market_metrics")
        
        if mm is None:
            return metrics_html
            
        if mm.get("total_market_size_usd") and mm["total_market_size_usd"] > 0:
            val = mm["total_market_size_usd"]
            metrics_html += f'<div class="metric-card"><div class="key-stat">${val/1e9:.1f}B</div><div class="stat-label">Market Size</div></div>'
        
        if mm.get("growth_rate_percent") and mm["growth_rate_percent"] > 0:
            val = mm["growth_rate_percent"]
            metrics_html += f'<div class="metric-card"><div class="key-stat">{val}%</div><div class="stat-label">Growth Rate</div></div>'
        
        if mm.get("projected_size_2027") and mm["projected_size_2027"] > 0:
            val = mm["projected_size_2027"]
            metrics_html += f'<div class="metric-card"><div class="key-stat">${val/1e9:.1f}B</div><div class="stat-label">2027 Projected</div></div>'

        log.debug("Generated metrics HTML")
        return metrics_html

    @classmethod
    def clean_html_for_pdf(cls, html: str) -> str:
        """Resolves CSS variables and removes external fonts for xhtml2pdf compatibility."""
        # 1. Remove :root block
        html = re.sub(r':root\s*\{[^}]*\}', '', html, flags=re.DOTALL)

        # 2. Resolve CSS Variables
        replacements = {
            r'var\(--primary-color\)': "#0f172a",
            r'var\(--secondary-color\)': "#1e293b",
            r'var\(--accent-color\)': "#3b82f6",
            r'var\(--text-color\)': "#334155",
            r'var\(--bg-color\)': "#f8fafc",
            r'var\(--card-bg\)': "#ffffff",
            r'var\(--border-color\)': "#e2e8f0",
        }
        for var_pattern, val in replacements.items():
            html = re.sub(var_pattern, val, html)

        # 3. Remove external Google fonts
        html = re.sub(r'<link[^>]+fonts\.googleapis\.com[^>]*>', '', html)
        html = re.sub(r'<link[^>]+fonts\.gstatic\.com[^>]*>', '', html)
        
        # 4. Remove download button
        html = re.sub(r'<div[^>]*class="no-print"[^>]*>.*?</div>', '', html, flags=re.DOTALL)

        # 5. Add PDF-specific overrides
        pdf_overrides = """
        <style>
            @page {
                size: a4;
                margin: 2.5cm 1.5cm 1.5cm 1.5cm;
            }
            body { font-family: Helvetica, Arial, sans-serif; }
            #report_logo_container {
                position: fixed;
                top: 20px;
                left: 20px;
                width: 150px;
                height: 40px;
                z-index: 9999;
            }
            #report_logo_container img {
                height: 30px !important;
                width: auto !important;
            }
            .container { width: 100% !important; max-width: 100% !important; padding: 0 !important; }
            .grid-container { display: block !important; }
            .chart-card { display: block !important; margin-bottom: 30px; page-break-inside: avoid; border: 1px solid #e2e8f0; }
            .section { page-break-inside: avoid; margin-bottom: 20px; background: #ffffff; border: 1px solid #e2e8f0; padding: 20px; }
            .market-metrics { display: block !important; width: 100%; }
            .metric-card { display: inline-block !important; width: 30%; background: #ffffff; border: 1px solid #e2e8f0; padding: 10px; margin: 5px; text-align: center; }
            h1 { font-size: 22pt; color: #0f172a; margin-top: 40px; }
            h2 { font-size: 18pt; color: #1e293b; border-bottom: 2px solid #3b82f6; }
            .key-stat { font-size: 20pt; color: #3b82f6; }
            img { max-width: 450px !important; height: auto !important; }
        </style>
        """
        html = html.replace("</head>", pdf_overrides + "</head>")
        
        log.debug("Cleaned HTML for PDF conversion")
        return html
