# ai/src/agents/insight_agent/services/chart_generator.py
import base64
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import pandas as pd

from io import BytesIO
from typing import List, Dict, Tuple, Optional

from ai.src.agents.insight_agent.utils.logger import log
from ai.src.agents.insight_agent.services.html_formatter import fmt_money


# Brand palette
ACCENT = '#7c3aed'      # Violet
ACCENT_DEEP = '#5b21b6'
INK = '#0d0122'
NEUTRAL = '#cbd5e1'

# Default matplotlib styling for all charts
plt.rcParams.update({
    'font.family': 'DejaVu Sans',
    'axes.edgecolor': '#ece9f4',
    'axes.labelcolor': '#3a364a',
    'axes.titlecolor': INK,
    'axes.titlesize': 12,
    'axes.titleweight': 'bold',
    'axes.labelsize': 10,
    'xtick.color': '#6b6480',
    'ytick.color': '#6b6480',
    'xtick.labelsize': 9,
    'ytick.labelsize': 9,
    'axes.spines.top': False,
    'axes.spines.right': False,
    'figure.facecolor': 'white',
    'axes.facecolor': 'white',
})


def _fmt_pct(v: float) -> str:
    return f"{v:.1f}%"


class ChartGenerator:
    """Generates charts for market analysis reports."""

    @staticmethod
    def fig_to_base64(fig) -> str:
        """Converts a Matplotlib figure to a Base64 string for HTML embedding."""
        buf = BytesIO()
        fig.savefig(buf, format='png', bbox_inches='tight')
        buf.seek(0)
        img_str = base64.b64encode(buf.read()).decode('utf-8')
        plt.clf() # Clear figure
        plt.close(fig)
        return f"data:image/png;base64,{img_str}"

    @classmethod
    def generate_funding_chart(cls, companies: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate funding comparison chart."""
        funding_data = [
            {"name": c["name"], "funding": c.get("funding_usd", 0) / 1e6}
            for c in companies if c.get("funding_usd")
        ]
        
        if len(funding_data) < 1:
            return None

        try:
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(funding_data).sort_values("funding", ascending=True)
            plt.barh(df['name'], df['funding'], color=ACCENT) # Indigo
            plt.title('Venture Capital & Funding Audit')
            plt.xlabel('Funding (M USD)')
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            top_fund = max(funding_data, key=lambda x: x['funding'])
            total_fund = sum(d['funding'] for d in funding_data)
            insight = (
                f"<b>Observation:</b> {top_fund['name']} has secured the highest funding at ${top_fund['funding']:.1f}M, "
                f"representing {(top_fund['funding']/total_fund)*100:.0f}% of the total funding pool tracked.<br>"
                f"<b>Interpretation:</b> The significant capital inflow suggests strong investor confidence and a resource advantage for R&D scaling.<br>"
                f"<b>Conclusion:</b> This financial runway positions {top_fund['name']} to lead in expensive capability development."
            )
            log.debug("Generated funding comparison chart")
            return ('Funding Comparison', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating funding chart: {e}")
            return None

    @classmethod
    def generate_revenue_chart(cls, companies: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate revenue comparison chart."""
        revenue_data = [
            {"name": c["name"], "revenue_usd": c["revenue_usd"]}
            for c in companies if c.get("revenue_usd")
        ]
        if len(revenue_data) < 1:
            return None

        try:
            plt.figure(figsize=(8, max(3, 0.6 * len(revenue_data) + 1.5)))
            df = pd.DataFrame(revenue_data).sort_values("revenue_usd", ascending=True)
            plt.barh(df['name'], df['revenue_usd'], color=ACCENT)
            plt.title('Revenue Performance Benchmarking')
            plt.xlabel('Revenue (USD)')
            plt.gca().xaxis.set_major_formatter(plt.FuncFormatter(lambda v, _: fmt_money(v).lstrip('$')))
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            top_rev = max(revenue_data, key=lambda x: x['revenue_usd'])
            if len(revenue_data) >= 2:
                avg_rev = sum(d['revenue_usd'] for d in revenue_data) / len(revenue_data)
                insight = (
                    f"<b>Observation:</b> {top_rev['name']} leads with {fmt_money(top_rev['revenue_usd'])} in revenue, "
                    f"versus a peer average of {fmt_money(avg_rev)}.<br>"
                    f"<b>Interpretation:</b> A material revenue gap signals superior commercialization and market adoption.<br>"
                    f"<b>Conclusion:</b> {top_rev['name']} demonstrates monetization maturity that competitors will need scale to match."
                )
            else:
                insight = (
                    f"<b>Observation:</b> Only {top_rev['name']} disclosed revenue data, totaling {fmt_money(top_rev['revenue_usd'])}.<br>"
                    f"<b>Interpretation:</b> Limited peer disclosure prevents direct benchmarking; results should be read in isolation.<br>"
                    f"<b>Conclusion:</b> Pull additional comparable filings to contextualize this figure."
                )
            log.debug("Generated revenue comparison chart")
            return ('Revenue Comparison', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating revenue chart: {e}")
            return None

    @classmethod
    def generate_market_share_chart(cls, companies: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate market share pie chart."""
        share_data = [
            {"name": c["name"], "share": c.get("market_share_percent", 0)}
            for c in companies if c.get("market_share_percent")
        ]
        if len(share_data) < 1:
            return None

        try:
            # Add a "Rest of market" slice when total < 100% to avoid the
            # misleading "this single player owns 100% of the pie" rendering.
            total = sum(d['share'] for d in share_data)
            plot_data = list(share_data)
            if total < 99.5:
                plot_data.append({"name": "Rest of market", "share": max(0.0, 100.0 - total)})

            palette = [ACCENT, ACCENT_DEEP, '#a78bfa', '#c4b5fd', '#ddd6fe', NEUTRAL]
            colors = [palette[i % len(palette)] for i in range(len(plot_data))]
            # Force the residual slice to neutral grey
            if total < 99.5:
                colors[-1] = NEUTRAL

            plt.figure(figsize=(7, 5))
            plt.pie(
                [d['share'] for d in plot_data],
                labels=[d['name'] for d in plot_data],
                autopct='%1.1f%%',
                startangle=90,
                colors=colors,
                wedgeprops={'linewidth': 2, 'edgecolor': 'white'},
            )
            plt.title('Market Share Distribution')
            plt.axis('equal')
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            top = max(share_data, key=lambda x: x['share'])
            ranked = sorted([d['share'] for d in share_data], reverse=True)
            n = len(share_data)

            if n >= 3:
                top_n = sum(ranked[:3])
                insight = (
                    f"<b>Observation:</b> {top['name']} leads with {_fmt_pct(top['share'])} of the market. "
                    f"The top 3 players control {_fmt_pct(top_n)} combined.<br>"
                    f"<b>Interpretation:</b> Concentration of this magnitude points to an oligopolistic structure where leaders set pricing and standards.<br>"
                    f"<b>Conclusion:</b> Challengers will need niche specialization or technical moats to gain share."
                )
            elif n == 2:
                insight = (
                    f"<b>Observation:</b> {top['name']} holds {_fmt_pct(top['share'])} of the disclosed market share, "
                    f"with the remaining peer at {_fmt_pct(ranked[1])}.<br>"
                    f"<b>Interpretation:</b> The disclosed players together cover {_fmt_pct(sum(ranked))}; the rest of the market is fragmented or undisclosed.<br>"
                    f"<b>Conclusion:</b> The competitive gap between the two named players defines the strategic tension to watch."
                )
            else:
                insight = (
                    f"<b>Observation:</b> Only {top['name']} reports a market-share figure, at {_fmt_pct(top['share'])}.<br>"
                    f"<b>Interpretation:</b> Without comparable peer figures, this number sizes one player against the total market — not against rivals.<br>"
                    f"<b>Conclusion:</b> Treat as an anchor point and seek additional disclosures before drawing concentration conclusions."
                )
            log.debug("Generated market share chart")
            return ('Market Share', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating market share chart: {e}")
            return None

    @classmethod
    def generate_timeline_chart(cls, timeline: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate market evolution timeline chart."""
        if len(timeline) < 2:
            return None

        try:
            timeline_data = [
                {"year": t["year"], "value": t.get("value", 0)}
                for t in sorted(timeline, key=lambda x: x["year"])
            ]
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(timeline_data)
            plt.plot(df['year'], df['value'], marker='o', linestyle='-', color=ACCENT, linewidth=2.5, markersize=7)
            plt.fill_between(df['year'], df['value'], alpha=0.08, color=ACCENT)
            plt.title('Market Evolution Over Time')
            plt.ylabel('Market Size (USD)')
            plt.gca().yaxis.set_major_formatter(plt.FuncFormatter(lambda v, _: fmt_money(v).lstrip('$')))
            plt.grid(True, linestyle=':', alpha=0.4)
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            start_val = timeline_data[0]['value']
            end_val = timeline_data[-1]['value']
            growth = ((end_val - start_val) / start_val) * 100 if start_val else 0
            trend = "expansion" if end_val > start_val else "contraction"
            insight = (
                f"<b>Observation:</b> The market moved from {fmt_money(start_val)} in {timeline_data[0]['year']} "
                f"to {fmt_money(end_val)} in {timeline_data[-1]['year']} — a {growth:+.1f}% change.<br>"
                f"<b>Interpretation:</b> This {trend} trajectory reflects shifting adoption rates and category maturity.<br>"
                f"<b>Conclusion:</b> Plan capacity and capital allocation against this trend line, not against a single point estimate."
            )
            log.debug("Generated timeline chart")
            return ('Market Evolution', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating timeline chart: {e}")
            return None

    @classmethod
    def generate_regional_chart(cls, regional: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate regional market distribution chart."""
        if len(regional) < 2:
            return None

        try:
            regional_data = [
                {"region": r["region"], "size": r.get("market_size_usd", 0) / 1e6}
                for r in regional
            ]
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(regional_data).sort_values("size", ascending=True)
            plt.barh(df['region'], df['size'], color=ACCENT_DEEP) # Dark Slate
            plt.title('Regional Market Capitalization Breakdown')
            plt.xlabel('Market Size (M USD)')
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            top_reg = max(regional_data, key=lambda x: x['size'])
            insight = (
                f"<b>Observation:</b> {top_reg['region']} represents the largest market segment at ${top_reg['size']:.1f}M.<br>"
                f"<b>Interpretation:</b> This regional dominance highlights specific economic or technological adoption drivers in that area.<br>"
                f"<b>Conclusion:</b> Global strategies must prioritize {top_reg['region']} for immediate revenue impact."
            )
            log.debug("Generated regional chart")
            return ('Regional Analysis', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating regional chart: {e}")
            return None

    @classmethod
    def generate_valuation_chart(cls, companies: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate valuation comparison chart."""
        valuation_data = [
            {"name": c["name"], "valuation": c.get("valuation_usd", 0) / 1e9}
            for c in companies if c.get("valuation_usd")
        ]
        
        if len(valuation_data) < 1:
            return None

        try:
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(valuation_data)
            plt.barh(df['name'], df['valuation'], color=ACCENT) # Indigo
            plt.title('Market Valuation Analysis')
            plt.xlabel('Valuation (B USD)')
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            top_val = max(valuation_data, key=lambda x: x['valuation'])
            insight = (
                f"<b>Observation:</b> {top_val['name']} commands the highest valuation at ${top_val['valuation']:.1f}B.<br>"
                f"<b>Interpretation:</b> Investors are pricing in massive future potential, possibly expecting this player to define the category.<br>"
                f"<b>Conclusion:</b> {top_val['name']} is the current benchmark for market value and expectations."
            )
            log.debug("Generated valuation chart")
            return ('Valuation Comparison', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating valuation chart: {e}")
            return None

    @classmethod
    def generate_capital_efficiency_chart(cls, companies: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate capital efficiency (Valuation / Total Funding) chart."""
        efficiency_data = []
        for c in companies:
            val = c.get("valuation_usd")
            funding = c.get("total_funding_usd")
            if val and funding and funding > 0:
                efficiency_data.append({
                    "name": c["name"],
                    "efficiency": val / funding
                })
        
        if len(efficiency_data) < 2:
            return None

        try:
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(efficiency_data).sort_values("efficiency", ascending=True)
            plt.barh(df['name'], df['efficiency'], color=ACCENT_DEEP) # Indigo-800
            plt.title('Capital Efficiency Audit (Valuation / Total Funding)')
            plt.xlabel('Multiple (x)')
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            avg_eff = sum(d['efficiency'] for d in efficiency_data) / len(efficiency_data)
            insight = (
                f"<b>Observation:</b> The peer average capital efficiency multiplier is {avg_eff:.1f}x.<br>"
                f"<b>Interpretation:</b> Higher ratios indicate a superior ability to convert invested capital into shareholder value (market premium).<br>"
                f"<b>Conclusion:</b> High-efficiency players demonstrate stronger unit economics and lower burn rates relative to scale."
            )
            return ('Capital Efficiency Analysis', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating efficiency chart: {e}")
            return None

    @classmethod
    def generate_productivity_chart(cls, companies: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate productivity benchmarking (Revenue / Employee) chart."""
        prod_data = []
        for c in companies:
            rev = c.get("revenue_usd")
            emp = c.get("employee_count")
            if rev and emp and emp > 0:
                prod_data.append({
                    "name": c["name"],
                    "productivity": (rev / emp) / 1000 # K USD per emp
                })
        
        if len(prod_data) < 2:
            return None

        try:
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(prod_data).sort_values("productivity", ascending=True)
            plt.barh(df['name'], df['productivity'], color=ACCENT_DEEP) # Slate-800
            plt.title('Organization Productivity Audit (Revenue per Employee)')
            plt.xlabel('Revenue per Employee (K USD)')
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            max_prod = max(prod_data, key=lambda x: x['productivity'])
            insight = (
                f"<b>Observation:</b> {max_prod['name']} leads productivity with ${max_prod['productivity']:.0f}K revenue per employee.<br>"
                f"<b>Interpretation:</b> High revenue-per-employee suggests lean operations, high automation, or dominant market pricing power.<br>"
                f"<b>Conclusion:</b> This metric is a key indicator of organizational scalability and future margin potential."
            )
            return ('Productivity Benchmarking', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating productivity chart: {e}")
            return None

    @classmethod
    def generate_market_concentration_chart(cls, companies: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate market concentration analysis. Requires >=3 disclosed players."""
        share_data = [c.get("market_share_percent", 0) for c in companies if c.get("market_share_percent")]
        if len(share_data) < 3:
            # Concentration analysis is meaningless with fewer than 3 players;
            # don't render it rather than emit a misleading "top 3 = X%" chart.
            return None

        share_data.sort(reverse=True)
        top_3 = sum(share_data[:3])
        rest = max(0.0, 100.0 - top_3)

        try:
            plt.figure(figsize=(6, 4))
            plt.pie(
                [top_3, rest],
                labels=['Top 3 Leaders', 'Rest of market'],
                autopct='%1.1f%%',
                startangle=140,
                colors=[ACCENT, NEUTRAL],
                wedgeprops={'linewidth': 2, 'edgecolor': 'white'},
            )
            plt.title('Industry Concentration')
            plt.axis('equal')
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            if top_3 >= 60:
                interp = "Concentration above 60% signals an oligopolistic structure with elevated entry barriers."
            elif top_3 >= 30:
                interp = "Moderate concentration: leaders are visible but the long tail still drives material share."
            else:
                interp = "Low concentration: a fragmented market where share gains can come from many directions."

            insight = (
                f"<b>Observation:</b> The top 3 disclosed players represent {_fmt_pct(top_3)} of the identified market.<br>"
                f"<b>Interpretation:</b> {interp}<br>"
                f"<b>Conclusion:</b> Entry strategy should map to this structure — niche disruption for concentrated markets, scale plays for fragmented ones."
            )
            return ('Market Concentration Analysis', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating concentration chart: {e}")
            return None

    @classmethod
    def generate_bubble_positioning_chart(cls, companies: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate high-level Strategic Positioning Matrix (Bubble Chart)."""
        bubble_data = []
        for c in companies:
            if all(k in c and c[k] for k in ["name", "market_share_percent", "growth_rate_percent", "valuation_usd"]):
                bubble_data.append({
                    "name": c["name"],
                    "share": c["market_share_percent"],
                    "growth": c["growth_rate_percent"],
                    "valuation": c["valuation_usd"] / 1e9 # B USD
                })
        
        if len(bubble_data) < 2:
            return None

        try:
            plt.figure(figsize=(10, 6))
            df = pd.DataFrame(bubble_data)
            
            scatter = plt.scatter(
                df['share'], 
                df['growth'], 
                s=df['valuation']*100, # Scale bubble size
                alpha=0.6, 
                c='#4f46e5' # Indigo
            )
            
            # Add labels to bubbles
            for i, row in df.iterrows():
                plt.annotate(row['name'], (row['share'], row['growth']), 
                             textcoords="offset points", xytext=(0,10), ha='center', fontsize=9)
            
            plt.title('Strategic Positioning Matrix')
            plt.xlabel('Market Share (%)')
            plt.ylabel('Annual Growth Rate (%)')
            plt.grid(True, linestyle='--', alpha=0.5)
            
            # Add quadrant lines (averages)
            plt.axvline(df['share'].mean(), color='gray', linestyle='--', alpha=0.3)
            plt.axhline(df['growth'].mean(), color='gray', linestyle='--', alpha=0.3)
            
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            insight = (
                "<b>Observation:</b> This matrix maps companies based on their market reach (Share) vs. momentum (Growth). "
                "The size of the bubble represents total market valuation.<br>"
                "<b>Interpretation:</b> Top-right players are 'Market Leaders', Top-left are 'High-Growth Challengers', "
                "Bottom-right are 'Mature Incumbents'.<br>"
                "<b>Conclusion:</b> Successful strategies focus on shifting from 'Challenger' to 'Leader' by scaling share while maintaining growth velocity."
            )
            return ('Strategic Positioning Matrix', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating bubble chart: {e}")
            return None

    @classmethod
    def generate_revenue_multiples_chart(cls, companies: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate revenue multiples comparison chart."""
        multi_data = [
            {"name": c["name"], "multiple": c.get("revenue_multiple", 0)}
            for c in companies if c.get("revenue_multiple")
        ]
        
        if len(multi_data) < 2:
            return None

        try:
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(multi_data).sort_values("multiple", ascending=True)
            plt.barh(df['name'], df['multiple'], color=ACCENT) # Deep Indigo
            plt.title('Revenue Multiple Benchmarking (Valuation/Revenue)')
            plt.xlabel('Multiple (x)')
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            avg_multi = sum(d['multiple'] for d in multi_data) / len(multi_data)
            insight = (
                f"<b>Observation:</b> The average revenue multiple across peers is {avg_multi:.1f}x.<br>"
                f"<b>Interpretation:</b> Higher multiples indicate significant 'growth premium' and intangible value (IP, network effects).<br>"
                f"<b>Conclusion:</b> This chart reveals which players the market considers 'Efficiency Leaders' vs 'Growth Betas'."
            )
            return ('Revenue Multiples Analysis', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating revenue multiples chart: {e}")
            return None

    @classmethod
    def generate_growth_benchmarking_chart(cls, companies: List[Dict]) -> Optional[Tuple[str, str, str]]:
        """Generate growth rate comparison chart."""
        growth_data = [
            {"name": c["name"], "growth": c.get("growth_rate_percent", 0)}
            for c in companies if c.get("growth_rate_percent")
        ]
        
        if len(growth_data) < 2:
            return None

        try:
            plt.figure(figsize=(8, 4))
            df = pd.DataFrame(growth_data).sort_values("growth", ascending=True)
            plt.barh(df['name'], df['growth'], color=ACCENT)
            plt.title('Annual Growth Rate Benchmarking')
            plt.xlabel('Growth Rate (%)')
            plt.tight_layout()
            chart_b64 = cls.fig_to_base64(plt.gcf())

            max_growth = max(growth_data, key=lambda x: x['growth'])
            insight = (
                f"<b>Observation:</b> {max_growth['name']} leads with a growth rate of {max_growth['growth']:.1f}%.<br>"
                f"<b>Interpretation:</b> Outsized growth in a competitive field suggests successful product-market fit or aggressive customer acquisition.<br>"
                f"<b>Conclusion:</b> High growth rates are critical valuation drivers for decision-makers looking at long-term scale."
            )
            return ('Growth Benchmarking', chart_b64, insight)
        except Exception as e:
            log.error(f"Error generating growth chart: {e}")
            return None

    @classmethod
    def generate_all_charts(cls, extracted_data: Dict) -> List[Tuple[str, str, str]]:
        """Generate all applicable charts from extracted data."""
        chart_files = []
        companies = extracted_data.get("companies", [])

        # Generate each chart type
        charts = [
            cls.generate_funding_chart(companies),
            cls.generate_revenue_chart(companies),
            cls.generate_market_share_chart(companies),
            cls.generate_timeline_chart(extracted_data.get("timeline_data") or []),
            cls.generate_regional_chart(extracted_data.get("regional_breakdown") or []),
            cls.generate_valuation_chart(companies),
            cls.generate_revenue_multiples_chart(companies),
            cls.generate_growth_benchmarking_chart(companies),
            cls.generate_bubble_positioning_chart(companies),
            cls.generate_capital_efficiency_chart(companies),
            cls.generate_productivity_chart(companies),
            cls.generate_market_concentration_chart(companies),
        ]

        for chart in charts:
            if chart:
                chart_files.append(chart)

        log.info(f"Generated {len(chart_files)} charts from extracted data")
        return chart_files
