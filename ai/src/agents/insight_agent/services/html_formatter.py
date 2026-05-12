# ai/src/agents/insight_agent/services/html_formatter.py
import re
from typing import List, Dict, Tuple

from ..utils.logger import log


def fmt_money(usd: float) -> str:
    """Smart USD formatting: $1.3T / $245.0B / $58.2M / $4.5K / $42."""
    if usd is None:
        return ""
    try:
        v = float(usd)
    except (TypeError, ValueError):
        return str(usd)
    abs_v = abs(v)
    if abs_v >= 1e12:
        return f"${v/1e12:.1f}T"
    if abs_v >= 1e9:
        return f"${v/1e9:.1f}B"
    if abs_v >= 1e6:
        return f"${v/1e6:.1f}M"
    if abs_v >= 1e3:
        return f"${v/1e3:.1f}K"
    return f"${v:.0f}"


def slugify(s: str) -> str:
    s = re.sub(r'[^\w\s-]', '', s, flags=re.UNICODE).strip().lower()
    return re.sub(r'[\s_-]+', '-', s)[:60]


class HTMLFormatter:
    """Formats analysis text and charts into HTML report content."""

    CHART_MAP = {
        "Competitive": ["Funding Comparison", "Revenue Comparison", "Market Share", "Market Concentration Analysis"],
        "Analysis": ["Capital Efficiency Analysis", "Productivity Benchmarking", "Revenue Multiples Analysis"],
        "Benchmarking": ["Growth Benchmarking", "Strategic Positioning Matrix"],
        "Player": ["Valuation Comparison", "Valuation Analysis"],
        "Overview": ["Market Evolution", "Regional Analysis", "Regional Market Capitalization Breakdown"],
        "Technology": ["Market Evolution"],
        "Trends": ["Market Evolution", "Regional Analysis"],
        "Future": ["Market Evolution"],
        "Strategic Recommendations": ["Valuation Comparison"],
        "Introduction": ["Market Evolution"],
    }

    @staticmethod
    def linkify_citations(text: str, valid_ids: set) -> str:
        """Turn `[Source ID: N]` markers into clickable superscript chips.

        Only IDs present in `valid_ids` (the final cited+rendered sources) are
        kept; references to filtered-out sources are stripped silently to
        avoid dead anchors.
        """
        def repl(m):
            try:
                n = int(m.group(1))
            except ValueError:
                return ""
            if n not in valid_ids:
                return ""
            return f'<sup class="cite"><a href="#src-{n}">{n}</a></sup>'
        # Collapse repeated whitespace left by stripped citations
        out = re.sub(r'\[Source ID:\s*(\d+)\]', repl, text)
        out = re.sub(r'[ \t]{2,}', ' ', out)
        return out

    @classmethod
    def format_to_html(cls, text: str, chart_files: List[Tuple[str, str, str]], valid_source_ids: set = None) -> Tuple[str, List[Tuple[str, str]]]:
        """Convert analysis text to HTML. Returns (html, section_anchors)
        where section_anchors = [(slug, title), ...] for TOC."""
        valid_source_ids = valid_source_ids or set()
        html_parts: List[str] = []
        anchors: List[Tuple[str, str]] = []

        sections_raw = re.split(r'\[SECTION:\s*(.*?)\]', text)
        chart_dict = {title: (fname, insight) for title, fname, insight in chart_files}

        start_idx = 1 if len(sections_raw) > 1 else 0
        section_num = 0

        for i in range(start_idx, len(sections_raw), 2):
            if i + 1 >= len(sections_raw):
                break

            header = sections_raw[i].strip()
            content = sections_raw[i + 1].strip()
            header_clean = re.sub(r'[#\*]', '', header).strip()
            if not header_clean:
                continue

            section_num += 1
            slug = f"sec-{section_num}-{slugify(header_clean)}"
            anchors.append((slug, header_clean))
            num_label = f"{section_num:02d}"

            html_parts.append(
                f'<section class="section" id="{slug}">'
                f'<h2 data-num="{num_label}">{header_clean}</h2>'
                f'<div class="content">'
            )

            # Body formatting: paragraphs/headings/bold/lists first (the
            # heading regex matches `#` which would otherwise collide with
            # the `#src-N` href anchors emitted by linkify_citations).
            content_html = content.replace("\n\n", "<p>").replace("\n", "<br>")
            content_html = re.sub(r'#+\s*(.*?)(<br>|$)', r'<h3>\1</h3>', content_html)
            content_html = re.sub(r'\*\*(.*?)\*\*', r'<b>\1</b>', content_html)

            if "- " in content_html or re.search(r'\d+\. ', content_html):
                content_html = cls._format_lists(content_html)

            # Now safely turn raw `[Source ID: N]` markers into anchor chips.
            content_html = cls.linkify_citations(content_html, valid_source_ids)

            html_parts.append(content_html)

            # Charts attached to this section
            for key, titles in cls.CHART_MAP.items():
                if key.lower() in header_clean.lower():
                    html_parts.append('<div class="grid-container">')
                    for t in titles:
                        if t in chart_dict:
                            fname_or_b64, insight = chart_dict[t]
                            html_parts.append(
                                f'<div class="chart-card">'
                                f'<h3>{t}</h3>'
                                f'<img src="{fname_or_b64}" alt="{t}">'
                                f'<div class="chart-insight">{insight}</div>'
                                f'</div>'
                            )
                            del chart_dict[t]
                    html_parts.append('</div>')

            html_parts.append('</div></section>')

        # Any remaining charts → Data Gallery section
        if chart_dict:
            section_num += 1
            slug = f"sec-{section_num}-data-gallery"
            anchors.append((slug, "Data Gallery"))
            num_label = f"{section_num:02d}"
            html_parts.append(
                f'<section class="section" id="{slug}">'
                f'<h2 data-num="{num_label}">Data Gallery</h2>'
                f'<div class="grid-container">'
            )
            for t, (fname_or_b64, insight) in chart_dict.items():
                html_parts.append(
                    f'<div class="chart-card">'
                    f'<h3>{t}</h3>'
                    f'<img src="{fname_or_b64}" alt="{t}">'
                    f'<div class="chart-insight">{insight}</div>'
                    f'</div>'
                )
            html_parts.append('</div></section>')

        log.debug(f"Formatted {section_num} sections into HTML")
        return "\n".join(html_parts), anchors

    @classmethod
    def _format_lists(cls, content_html: str) -> str:
        """Wrap bullet/numbered runs in <ul>/<ol>."""
        lines = content_html.split("<br>")
        out: List[str] = []
        in_ul = False
        in_ol = False

        for j, line in enumerate(lines):
            clean = line.strip()
            if clean.startswith("-"):
                if in_ol:
                    out.append("</ol>"); in_ol = False
                if not in_ul:
                    out.append("<ul>"); in_ul = True
                out.append(f"<li>{clean[1:].strip()}</li>")
            elif re.match(r'^\d+\.\s', clean):
                if in_ul:
                    out.append("</ul>"); in_ul = False
                if not in_ol:
                    out.append("<ol>"); in_ol = True
                m = re.match(r'^\d+\.\s+(.*)', clean)
                out.append(f"<li>{m.group(1) if m else clean}</li>")
            else:
                if in_ul:
                    out.append("</ul>"); in_ul = False
                if in_ol:
                    out.append("</ol>"); in_ol = False
                out.append(line)
                if j < len(lines) - 1:
                    out.append("<br>")

        if in_ul: out.append("</ul>")
        if in_ol: out.append("</ol>")
        return "".join(out)

    @classmethod
    def generate_metrics_html(cls, extracted: Dict) -> str:
        """Generate metric cards with smart unit formatting."""
        mm = (extracted or {}).get("market_metrics") or {}
        parts: List[str] = []

        size = mm.get("total_market_size_usd")
        if size and size > 0:
            parts.append(
                f'<div class="metric-card">'
                f'<div class="key-stat">{fmt_money(size)}</div>'
                f'<div class="stat-label">Market Size</div></div>'
            )

        growth = mm.get("growth_rate_percent")
        if growth and growth > 0:
            parts.append(
                f'<div class="metric-card">'
                f'<div class="key-stat">{growth:.1f}%</div>'
                f'<div class="stat-label">Growth Rate (CAGR)</div></div>'
            )

        projected = mm.get("projected_size_2027")
        if projected and projected > 0:
            parts.append(
                f'<div class="metric-card">'
                f'<div class="key-stat">{fmt_money(projected)}</div>'
                f'<div class="stat-label">2027 Projection</div></div>'
            )

        log.debug("Generated metrics HTML")
        return "".join(parts)

    @classmethod
    def generate_toc_html(cls, anchors: List[Tuple[str, str]]) -> str:
        """Generate table of contents from section anchors."""
        if not anchors:
            return ""
        items = "".join(
            f'<li><a href="#{slug}">{title}</a></li>'
            for slug, title in anchors
        )
        return (
            f'<nav class="toc" aria-label="Table of contents">'
            f'<div class="toc-title">Contents</div>'
            f'<ol>{items}</ol>'
            f'</nav>'
        )

    @classmethod
    def generate_sources_html(cls, sources: List[Dict]) -> str:
        """Sources list with anchors matching the inline citation IDs.

        Each source must carry an `id` field (its original ID from the
        extraction step); the anchor id will be `src-{id}` so inline
        citations link back here.
        """
        if not sources:
            return ""

        items: List[str] = []
        for src in sources:
            sid = src.get("id")
            if sid is None:
                continue
            title = src.get("title", "Unknown source")
            url = src.get("url", "#")
            items.append(
                f'<li id="src-{sid}">'
                f'<span class="src-title">{title}</span>'
                f'<a class="src-url" href="{url}" target="_blank" rel="noopener noreferrer">{url}</a>'
                f'</li>'
            )

        return (
            f'<section class="section" id="sources-section">'
            f'<h2 data-num="{len(items):02d}+">Sources</h2>'
            f'<ol>{"".join(items)}</ol>'
            f'</section>'
        )

    @classmethod
    def clean_html_for_pdf(cls, html: str) -> str:
        """Resolve CSS vars + add print overrides for xhtml2pdf."""
        # 1. Drop :root and resolve vars
        html = re.sub(r':root\s*\{[^}]*\}', '', html, flags=re.DOTALL)
        var_map = {
            r'var\(--ink\)': '#0d0122',
            r'var\(--ink-soft\)': '#1f1b2e',
            r'var\(--body\)': '#3a364a',
            r'var\(--muted\)': '#6b6480',
            r'var\(--line\)': '#ece9f4',
            r'var\(--line-soft\)': '#f4f1fa',
            r'var\(--bg\)': '#ffffff',
            r'var\(--bg-soft\)': '#faf8ff',
            r'var\(--accent\)': '#7c3aed',
            r'var\(--accent-soft\)': '#ede9fe',
            r'var\(--accent-strong\)': '#5b21b6',
        }
        for pat, val in var_map.items():
            html = re.sub(pat, val, html)

        # 2. Strip external fonts (xhtml2pdf can't fetch them)
        html = re.sub(r'<link[^>]+fonts\.googleapis\.com[^>]*>', '', html)
        html = re.sub(r'<link[^>]+fonts\.gstatic\.com[^>]*>', '', html)

        # 3. Strip the no-print download button block entirely
        html = re.sub(
            r'<div[^>]*class="no-print"[^>]*>.*?</div>',
            '',
            html,
            flags=re.DOTALL,
        )

        # 4. PDF-specific overrides — register a Unicode TTF, otherwise
        # xhtml2pdf falls back to Helvetica/Arial which mangle accents and
        # em-dashes to `?` / replacement chars.
        pdf_overrides = """
        <style>
            @font-face {
                font-family: 'DejaVu';
                src: url('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf');
            }
            @font-face {
                font-family: 'DejaVu';
                src: url('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf');
                font-weight: bold;
            }
            @font-face {
                font-family: 'DejaVu';
                src: url('/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf');
                font-style: italic;
            }
            @page { size: a4; margin: 1.8cm; }
            body, p, li, h1, h2, h3, h4, h5, h6, span, a, b, strong, em, i, div, td, th { font-family: 'DejaVu', Helvetica, Arial, sans-serif !important; }
            body { background: #ffffff !important; color: #3a364a !important; }
            .container { width: 100% !important; max-width: 100% !important; padding: 0 !important; }
            .topbar { border-bottom: 1px solid #ece9f4; padding-bottom: 12pt; margin-bottom: 24pt; }
            .brand-name { font-size: 12pt; font-weight: bold; color: #0d0122; }
            h1 { font-size: 26pt; color: #0d0122; margin: 0 0 10pt; font-weight: bold; }
            h2 { font-size: 16pt; color: #0d0122; border-bottom: 1px solid #ece9f4; padding-bottom: 6pt; margin: 24pt 0 12pt; font-weight: bold; }
            h3 { font-size: 12pt; color: #0d0122; margin: 14pt 0 6pt; font-weight: bold; }
            .eyebrow { font-size: 8pt; color: #7c3aed; letter-spacing: 2pt; text-transform: uppercase; }
            .hero-meta { font-size: 10pt; color: #6b6480; margin-top: 6pt; }
            .hero-meta span { display: inline-block; margin-right: 16pt; }
            .market-metrics { display: block !important; margin: 18pt 0 24pt; }
            .metric-card { display: inline-block !important; width: 30%; vertical-align: top; background: #faf8ff !important; border: 1px solid #ece9f4 !important; border-left: 3px solid #7c3aed !important; padding: 12pt !important; margin-right: 8pt; border-radius: 6pt; }
            .key-stat { font-size: 20pt; font-weight: bold; color: #0d0122; }
            .stat-label { font-size: 8pt; color: #6b6480; letter-spacing: 1pt; text-transform: uppercase; margin-top: 4pt; }
            .toc { background: #faf8ff !important; border: 1px solid #ece9f4 !important; padding: 14pt 18pt; border-radius: 6pt; margin-bottom: 24pt; }
            .toc-title { font-size: 8pt; color: #6b6480; letter-spacing: 2pt; text-transform: uppercase; margin-bottom: 8pt; }
            .toc ol { padding-left: 14pt; }
            .toc li { font-size: 10pt; padding: 3pt 0; }
            .toc a { color: #0d0122; }
            .section { page-break-inside: auto; margin-bottom: 24pt; }
            .grid-container { display: block !important; }
            .chart-card { display: block !important; margin: 14pt 0; padding: 14pt !important; border: 1px solid #ece9f4 !important; border-radius: 6pt; page-break-inside: avoid; background: #ffffff !important; }
            .chart-card h3 { font-size: 11pt; margin: 0 0 8pt; }
            .chart-card img { max-width: 460px !important; height: auto !important; }
            .chart-insight { background: #faf8ff !important; border-left: 3px solid #7c3aed !important; padding: 10pt 12pt; margin-top: 10pt; font-size: 9pt; }
            sup.cite a { background: #ede9fe; color: #5b21b6; padding: 0 3pt; font-size: 7pt; border-radius: 3pt; text-decoration: none; }
            #sources-section ol { padding-left: 0; }
            #sources-section li { padding: 8pt 0 8pt 36pt; border-bottom: 1px solid #f4f1fa; font-size: 10pt; position: relative; }
            .src-title { display: block; font-weight: bold; color: #0d0122; font-size: 10pt; margin-bottom: 2pt; }
            .src-url { display: block; color: #6b6480; font-size: 8pt; word-break: break-all; }
            p { font-size: 10.5pt; line-height: 1.5; margin: 0 0 8pt; }
            li { font-size: 10.5pt; }
            .footer { margin-top: 28pt; padding-top: 14pt; border-top: 1px solid #ece9f4; font-size: 8pt; color: #6b6480; }
        </style>
        """
        html = html.replace("</head>", pdf_overrides + "</head>")
        log.debug("Cleaned HTML for PDF conversion")
        return html
