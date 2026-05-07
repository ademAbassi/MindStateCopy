/**
 * Salle des Marchés — report / blotter / ticket exports.
 *
 * Three entry points:
 *   exportDailyReportPdf  → branded PDF summary (KPIs, FX, positions, brief)
 *   exportBlotterXlsx     → multi-sheet Excel for back-office analysts
 *   exportDealTicketPdf   → single-deal A5 ticket (paper archive format)
 *
 * All generators are synchronous except `exportDailyReportPdf`, which pre-fetches
 * the Amen Bank logo as a data URL to embed in the PDF.
 */

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import type { FxPair } from "../../../api/salleMarches";
import type {
    TradeBlotterEntry,
    DashboardKpis,
    ExposureSlice,
    CounterpartyVolume,
    VolumeByProduct,
} from "./demoData";

// ── Brand tokens ───────────────────────────────────────────────────────────
const AMEN_PINK: [number, number, number] = [196, 58, 146];   // var(--brand-primary, #C43A92)
const AMEN_ORANGE: [number, number, number] = [245, 130, 46]; // var(--brand-gradient-from, #F5822E)
const TEXT_DARK: [number, number, number] = [28, 28, 30];     // #1C1C1E
const TEXT_MUTED: [number, number, number] = [140, 140, 140]; // #8C8C8C
const BORDER_LIGHT: [number, number, number] = [229, 229, 229];
const GREEN: [number, number, number] = [2, 122, 72];         // #027A48
const RED: [number, number, number] = [180, 35, 24];          // #B42318

const LOGO_URL = "/amen_bank_logo.png";

// ── Helpers ────────────────────────────────────────────────────────────────
// jsPDF's default helvetica font can't render NARROW NO-BREAK SPACE (U+202F)
// nor NO-BREAK SPACE (U+00A0) that `toLocaleString("fr-FR")` inserts between
// thousands — those get substituted by "/" in the PDF. Normalize to a plain
// ASCII space before any text reaches jsPDF.
const normalizeSpaces = (s: string): string => s.replace(/[\u00A0\u202F]/g, " ");
const fmtThousands = (n: number, digits = 0): string =>
    normalizeSpaces(Math.abs(n).toLocaleString("fr-FR", { maximumFractionDigits: digits }));
const fmtTnd = (n: number): string => {
    const sign = n < 0 ? "-" : "";
    return `${sign}${fmtThousands(n)} TND`;
};
const fmtTndSigned = (n: number): string => (n >= 0 ? `+${fmtTnd(n)}` : fmtTnd(n));
const fmtPct = (n: number, digits = 2): string => `${n >= 0 ? "+" : ""}${n.toFixed(digits)}%`;
const fmtDateStamp = (d: Date): string =>
    `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
const fmtTimeStamp = (d: Date): string =>
    `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const fmtFileStamp = (d: Date): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Fetch the Amen Bank logo and encode it as a data URL for jsPDF.
 * Returns null on any error — the PDF will just render without a logo.
 */
async function loadLogoDataUrl(): Promise<string | null> {
    try {
        const res = await fetch(LOGO_URL);
        if (!res.ok) return null;
        const blob = await res.blob();
        return await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
        });
    } catch {
        return null;
    }
}

function drawHeader(doc: jsPDF, logoDataUrl: string | null, now: Date, userName: string): number {
    const pageW = doc.internal.pageSize.getWidth();

    // Top gradient band (simulated with two filled rectangles)
    doc.setFillColor(...AMEN_ORANGE);
    doc.rect(0, 0, pageW / 2, 3, "F");
    doc.setFillColor(...AMEN_PINK);
    doc.rect(pageW / 2, 0, pageW / 2, 3, "F");

    // Logo
    if (logoDataUrl) {
        try {
            doc.addImage(logoDataUrl, "PNG", 14, 10, 32, 14);
        } catch {
            /* non-blocking */
        }
    }

    // Vertical separator + title block
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.3);
    doc.line(50, 10, 50, 24);

    doc.setTextColor(...TEXT_DARK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("Salle des Marchés", 54, 16);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...TEXT_MUTED);
    doc.text("Rapport journalier — FX & Trésorerie", 54, 21);

    // Right-aligned meta
    doc.setFontSize(9);
    doc.setTextColor(...TEXT_DARK);
    const meta = [
        `Date : ${fmtDateStamp(now)}`,
        `Heure : ${fmtTimeStamp(now)}`,
        `Opérateur : ${userName}`,
    ];
    meta.forEach((line, i) => {
        doc.text(line, pageW - 14, 14 + i * 5, { align: "right" });
    });

    // Bottom border
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.3);
    doc.line(14, 30, pageW - 14, 30);

    return 36; // next Y
}

function drawFooter(doc: jsPDF) {
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const pages = doc.getNumberOfPages();

    for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setDrawColor(...BORDER_LIGHT);
        doc.setLineWidth(0.2);
        doc.line(14, pageH - 14, pageW - 14, pageH - 14);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(...TEXT_MUTED);
        doc.text(
            "Amen Bank · Salle des Marchés · Document interne — Confidentiel",
            14,
            pageH - 9,
        );
        doc.text(`Page ${i} / ${pages}`, pageW - 14, pageH - 9, { align: "right" });
    }
}

function drawSectionTitle(doc: jsPDF, title: string, y: number): number {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...AMEN_PINK);
    doc.text(title.toUpperCase(), 14, y);
    doc.setDrawColor(...AMEN_PINK);
    doc.setLineWidth(0.6);
    doc.line(14, y + 1.5, 14 + doc.getTextWidth(title.toUpperCase()) + 2, y + 1.5);
    return y + 6;
}

function drawKpiCards(doc: jsPDF, kpis: DashboardKpis, y: number): number {
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 14;
    const gap = 4;
    const cardW = (pageW - margin * 2 - gap * 3) / 4;
    const cardH = 22;

    const cards: { label: string; value: string; tint: [number, number, number] }[] = [
        { label: "Notionnel jour", value: fmtTnd(kpis.notionalTnd), tint: [250, 250, 250] },
        { label: "P&L jour", value: fmtTndSigned(kpis.pnlDay), tint: kpis.pnlDay >= 0 ? [237, 248, 242] : [253, 237, 235] },
        { label: "Deals / hit rate", value: `${kpis.dealsCount}  ·  ${(kpis.hitRate * 100).toFixed(0)}%`, tint: [250, 250, 250] },
        { label: "P&L YTD", value: fmtTndSigned(kpis.pnlYtd), tint: kpis.pnlYtd >= 0 ? [237, 248, 242] : [253, 237, 235] },
    ];

    cards.forEach((c, i) => {
        const x = margin + i * (cardW + gap);
        doc.setFillColor(...c.tint);
        doc.setDrawColor(...BORDER_LIGHT);
        doc.setLineWidth(0.3);
        doc.roundedRect(x, y, cardW, cardH, 2, 2, "FD");

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(...TEXT_MUTED);
        doc.text(c.label.toUpperCase(), x + 4, y + 6);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        const valueColor =
            c.label.startsWith("P&L") && c.value.startsWith("-") ? RED :
            c.label.startsWith("P&L") ? GREEN : TEXT_DARK;
        doc.setTextColor(...valueColor);
        doc.text(c.value, x + 4, y + 15);
    });

    return y + cardH + 6;
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. Daily report PDF
// ═══════════════════════════════════════════════════════════════════════════

export type DailyReportInput = {
    userName: string;
    generatedAt: Date;
    basket: FxPair[];
    blotter: TradeBlotterEntry[];
    kpis: DashboardKpis;
    exposures: ExposureSlice[];
    topCounterparties: CounterpartyVolume[];
    volumeByProduct: VolumeByProduct[];
    brief: { tag: string; title: string; body: string }[];
};

export async function exportDailyReportPdf(input: DailyReportInput): Promise<void> {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const logo = await loadLogoDataUrl();

    let y = drawHeader(doc, logo, input.generatedAt, input.userName);

    // KPI cards
    y = drawSectionTitle(doc, "Synthèse du jour", y);
    y = drawKpiCards(doc, input.kpis, y);

    // FX basket
    y = drawSectionTitle(doc, "Panier FX — interbancaire TND", y);
    autoTable(doc, {
        startY: y,
        head: [["Paire", "Bid", "Mid", "Ask", "Spread", "Var. J-1"]],
        body: input.basket.map((p) => [
            p.pair,
            p.bid.toFixed(4),
            p.mid.toFixed(4),
            p.ask.toFixed(4),
            p.spread.toFixed(4),
            fmtPct(p.changePct),
        ]),
        theme: "grid",
        styles: { font: "helvetica", fontSize: 9, cellPadding: 2, lineColor: BORDER_LIGHT, lineWidth: 0.2 },
        headStyles: { fillColor: AMEN_PINK, textColor: 255, fontStyle: "bold", fontSize: 9 },
        columnStyles: {
            0: { fontStyle: "bold" },
            1: { halign: "right" },
            2: { halign: "right" },
            3: { halign: "right" },
            4: { halign: "right", textColor: TEXT_MUTED },
            5: { halign: "right" },
        },
        margin: { left: 14, right: 14 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

    // Blotter
    if (y > 220) { doc.addPage(); y = 20; }
    y = drawSectionTitle(doc, "Blotter — deals du jour", y);
    autoTable(doc, {
        startY: y,
        head: [["Heure", "ID", "Produit", "Paire", "Sens", "Notionnel", "Taux", "Val. date", "Contrepartie", "P&L"]],
        body: input.blotter.map((b) => [
            b.timestamp,
            b.id,
            b.product,
            b.pair,
            b.side,
            `${fmtThousands(b.notional)} ${b.notionalCcy}`,
            b.rate.toFixed(4),
            b.valueDate,
            b.counterparty,
            fmtTndSigned(b.pnl),
        ]),
        theme: "grid",
        styles: { font: "helvetica", fontSize: 7.5, cellPadding: 1.5, lineColor: BORDER_LIGHT, lineWidth: 0.15 },
        headStyles: { fillColor: AMEN_PINK, textColor: 255, fontStyle: "bold", fontSize: 8 },
        columnStyles: {
            9: { halign: "right" },
        },
        didParseCell: (data) => {
            if (data.section === "body" && data.column.index === 9) {
                const raw = data.row.raw as string[];
                const pnlStr = raw[9];
                if (pnlStr.startsWith("-")) data.cell.styles.textColor = RED;
                else if (pnlStr.startsWith("+")) data.cell.styles.textColor = GREEN;
            }
        },
        margin: { left: 14, right: 14 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

    // Exposures + Volume by product side-by-side.
    // Both tables share the same startY but may have different heights —
    // track each finalY and advance `y` to the max so the next section
    // never overlaps the longer of the two.
    if (y > 230) { doc.addPage(); y = 20; }
    y = drawSectionTitle(doc, "Exposition & Volume", y);
    const sideStartY = y;

    autoTable(doc, {
        startY: sideStartY,
        head: [["Devise", "Exposition TND (brut)"]],
        body: input.exposures.map((e) => [e.currency, fmtTnd(e.notionalTnd)]),
        theme: "grid",
        styles: { font: "helvetica", fontSize: 9, cellPadding: 2, lineColor: BORDER_LIGHT, lineWidth: 0.2 },
        headStyles: { fillColor: AMEN_ORANGE, textColor: 255, fontStyle: "bold" },
        columnStyles: { 1: { halign: "right" } },
        margin: { left: 14 },
        tableWidth: 85,
    });
    const leftFinalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

    autoTable(doc, {
        startY: sideStartY,
        head: [["Produit", "Nb", "Volume TND"]],
        body: input.volumeByProduct.map((v) => [v.product, v.count, fmtTnd(v.notionalTnd)]),
        theme: "grid",
        styles: { font: "helvetica", fontSize: 9, cellPadding: 2, lineColor: BORDER_LIGHT, lineWidth: 0.2 },
        headStyles: { fillColor: AMEN_ORANGE, textColor: 255, fontStyle: "bold" },
        columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
        margin: { left: 109 },
        tableWidth: 85,
    });
    const rightFinalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
    y = Math.max(leftFinalY, rightFinalY) + 8;

    // Top counterparties
    if (y > 230) { doc.addPage(); y = 20; }
    y = drawSectionTitle(doc, "Top 5 contreparties", y);
    autoTable(doc, {
        startY: y,
        head: [["Rang", "Contrepartie", "Volume traité (TND)"]],
        body: input.topCounterparties.map((c, i) => [`${i + 1}`, c.name, fmtTnd(c.notionalTnd)]),
        theme: "grid",
        styles: { font: "helvetica", fontSize: 9, cellPadding: 2.5, lineColor: BORDER_LIGHT, lineWidth: 0.2 },
        headStyles: { fillColor: AMEN_PINK, textColor: 255, fontStyle: "bold" },
        columnStyles: { 0: { halign: "center", cellWidth: 20 }, 2: { halign: "right" } },
        margin: { left: 14, right: 14 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

    // Morning brief
    if (y > 230) { doc.addPage(); y = 20; }
    y = drawSectionTitle(doc, "Morning brief", y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...TEXT_DARK);
    for (const item of input.brief) {
        if (y > 270) { doc.addPage(); y = 20; }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(...AMEN_PINK);
        doc.text(`[${item.tag}]`, 14, y);
        doc.setTextColor(...TEXT_DARK);
        const titleWidth = doc.getTextWidth(`[${item.tag}]`);
        doc.text(item.title, 14 + titleWidth + 2, y);
        y += 4;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(...TEXT_MUTED);
        const lines = doc.splitTextToSize(item.body, 180);
        doc.text(lines, 14, y);
        y += lines.length * 4.2 + 3;
    }

    drawFooter(doc);

    const fileName = `Rapport_SalleDesMarches_AmenBank_${fmtFileStamp(input.generatedAt)}.pdf`;
    doc.save(fileName);
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. Blotter XLSX
// ═══════════════════════════════════════════════════════════════════════════

export type BlotterXlsxInput = {
    generatedAt: Date;
    basket: FxPair[];
    blotter: TradeBlotterEntry[];
    kpis: DashboardKpis;
    exposures: ExposureSlice[];
    volumeByProduct: VolumeByProduct[];
    topCounterparties: CounterpartyVolume[];
};

export function exportBlotterXlsx(input: BlotterXlsxInput): void {
    const wb = XLSX.utils.book_new();

    // ── Sheet 1 : FX basket ────────────────────────────────────────────────
    const fxRows: (string | number)[][] = [
        ["Paire", "Bid", "Mid", "Ask", "Spread", "Var. J-1 (%)", "Mise à jour"],
        ...input.basket.map((p) => [
            p.pair,
            p.bid,
            p.mid,
            p.ask,
            p.spread,
            p.changePct,
            new Date(p.updatedAt).toLocaleString("fr-FR"),
        ]),
    ];
    const fxSheet = XLSX.utils.aoa_to_sheet(fxRows);
    fxSheet["!cols"] = [{ wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, fxSheet, "FX Panier");

    // ── Sheet 2 : Blotter ──────────────────────────────────────────────────
    const blotterRows: (string | number)[][] = [
        ["Heure", "ID", "Produit", "Paire", "Sens", "Notionnel", "Devise", "Taux", "Date valeur", "Contrepartie", "P&L (TND)"],
        ...input.blotter.map((b) => [
            b.timestamp, b.id, b.product, b.pair, b.side,
            b.notional, b.notionalCcy, b.rate, b.valueDate, b.counterparty, b.pnl,
        ]),
    ];
    const blotterSheet = XLSX.utils.aoa_to_sheet(blotterRows);
    blotterSheet["!cols"] = [
        { wch: 8 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 8 },
        { wch: 14 }, { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 22 }, { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, blotterSheet, "Blotter");

    // ── Sheet 3 : KPIs & agrégats ──────────────────────────────────────────
    const kpiRows: (string | number)[][] = [
        ["Indicateur", "Valeur"],
        ["Notionnel jour (TND)", input.kpis.notionalTnd],
        ["P&L jour (TND)", input.kpis.pnlDay],
        ["P&L MTD (TND)", input.kpis.pnlMtd],
        ["P&L YTD (TND)", input.kpis.pnlYtd],
        ["Nombre de deals", input.kpis.dealsCount],
        ["Hit rate (%)", Number((input.kpis.hitRate * 100).toFixed(2))],
        [],
        ["Exposition par devise (TND brut)"],
        ["Devise", "Notionnel TND"],
        ...input.exposures.map((e) => [e.currency, e.notionalTnd]),
        [],
        ["Volume par produit"],
        ["Produit", "Nombre", "Volume TND"],
        ...input.volumeByProduct.map((v) => [v.product, v.count, v.notionalTnd]),
        [],
        ["Top contreparties"],
        ["Rang", "Contrepartie", "Volume TND"],
        ...input.topCounterparties.map((c, i) => [i + 1, c.name, c.notionalTnd]),
    ];
    const kpiSheet = XLSX.utils.aoa_to_sheet(kpiRows);
    kpiSheet["!cols"] = [{ wch: 32 }, { wch: 18 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, kpiSheet, "KPIs");

    // ── Meta ───────────────────────────────────────────────────────────────
    wb.Props = {
        Title: "Blotter Salle des Marchés — Amen Bank",
        Subject: "Rapport journalier FX & Trésorerie",
        Author: "Salle des Marchés · Amen Bank",
        CreatedDate: input.generatedAt,
    };

    const fileName = `Blotter_SalleDesMarches_${fmtFileStamp(input.generatedAt)}.xlsx`;
    XLSX.writeFile(wb, fileName);
}

// ═══════════════════════════════════════════════════════════════════════════
// 3. Deal ticket PDF (A5)
// ═══════════════════════════════════════════════════════════════════════════

export type DealTicketInput = {
    userName: string;
    generatedAt: Date;
    deal: TradeBlotterEntry;
};

export async function exportDealTicketPdf(input: DealTicketInput): Promise<void> {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });
    const logo = await loadLogoDataUrl();
    const pageW = doc.internal.pageSize.getWidth();

    // Header band
    doc.setFillColor(...AMEN_PINK);
    doc.rect(0, 0, pageW, 3, "F");

    if (logo) {
        try { doc.addImage(logo, "PNG", 12, 8, 28, 12); } catch { /* ignore */ }
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...TEXT_DARK);
    doc.text("Ticket de transaction", pageW - 12, 13, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(`Salle des Marchés · ${fmtDateStamp(input.generatedAt)} · ${fmtTimeStamp(input.generatedAt)}`,
        pageW - 12, 18, { align: "right" });

    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.3);
    doc.line(12, 24, pageW - 12, 24);

    // Deal ID big
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(...AMEN_PINK);
    doc.text(input.deal.id, 12, 36);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...TEXT_DARK);
    doc.text(`${input.deal.product}  ·  ${input.deal.pair}  ·  ${input.deal.side}`, 12, 42);

    // Table of details
    autoTable(doc, {
        startY: 48,
        body: [
            ["Contrepartie", input.deal.counterparty],
            ["Notionnel", `${fmtThousands(input.deal.notional)} ${input.deal.notionalCcy}`],
            ["Taux appliqué", input.deal.rate.toFixed(4)],
            ["Contre-valeur TND", fmtTnd(input.deal.notional * input.deal.rate)],
            ["Date de valeur", input.deal.valueDate],
            ["Heure d'exécution", input.deal.timestamp],
            ["P&L estimé", fmtTndSigned(input.deal.pnl)],
        ],
        theme: "plain",
        styles: { font: "helvetica", fontSize: 10, cellPadding: 2.2 },
        columnStyles: {
            0: { fontStyle: "bold", textColor: TEXT_MUTED, cellWidth: 42 },
            1: { fontStyle: "bold", textColor: TEXT_DARK },
        },
        margin: { left: 12, right: 12 },
        didParseCell: (data) => {
            if (data.section === "body" && data.row.index === 6 && data.column.index === 1) {
                data.cell.styles.textColor = input.deal.pnl >= 0 ? GREEN : RED;
            }
        },
    });

    // Signature block
    const pageH = doc.internal.pageSize.getHeight();
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.2);
    doc.line(12, pageH - 38, 80, pageH - 38);
    doc.line(pageW - 80, pageH - 38, pageW - 12, pageH - 38);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(`Opérateur : ${input.userName}`, 12, pageH - 34);
    doc.text("Validation risques", pageW - 12, pageH - 34, { align: "right" });

    // Footer
    doc.setFontSize(7);
    doc.text("Amen Bank · Salle des Marchés · Document interne", pageW / 2, pageH - 10, { align: "center" });

    const fileName = `Ticket_${input.deal.id}_${fmtFileStamp(input.generatedAt)}.pdf`;
    doc.save(fileName);
}
