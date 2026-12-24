import { jsPDF } from 'jspdf';
import { CONTACT_PHONE } from '../../lib/constants';

export interface PdfReport {
  filename: string;
  title: string;
  columns: string[];
  rows: (string | number)[][];
  summary?: { label: string; value: string }[];
}

const ACCENT = [112, 87, 151] as const;
const INK = [39, 40, 49] as const;
const MUTED = [105, 108, 119] as const;
const BORDER = [224, 225, 231] as const;
const PAPER = [248, 248, 250] as const;

export function createPdfReport(report: PdfReport): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 54;
  const contentWidth = pageWidth - margin * 2;
  const exportDate = new Date().toLocaleString('fr-FR');
  const columns = report.columns.length ? report.columns : ['Détail'];
  let cursorY = 0;

  const drawHeader = () => {
    doc.setFillColor(...ACCENT);
    doc.circle(margin + 10, 47, 10, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('V', margin + 10, 51, { align: 'center' });
    doc.setTextColor(...ACCENT);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('VotesLab', margin + 27, 52);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.8);
    doc.line(margin, 66, pageWidth - margin, 66);
    doc.setTextColor(...INK);
    doc.setFontSize(15);
    doc.text(doc.splitTextToSize(report.title, contentWidth), margin, 94);
    doc.setTextColor(...MUTED);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(exportDate, pageWidth - margin, 94, { align: 'right' });
    cursorY = 120;
  };

  const drawTableHeader = () => {
    const columnWidth = contentWidth / columns.length;
    doc.setFillColor(...PAPER);
    doc.rect(margin, cursorY, contentWidth, 25, 'F');
    doc.setDrawColor(...BORDER);
    doc.line(margin, cursorY, pageWidth - margin, cursorY);
    doc.line(margin, cursorY + 25, pageWidth - margin, cursorY + 25);
    doc.setTextColor(...ACCENT);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    columns.forEach((column, index) => {
      doc.text(doc.splitTextToSize(column, Math.max(28, columnWidth - 12)), margin + index * columnWidth + 6, cursorY + 16);
    });
    cursorY += 25;
  };

  const newPage = () => {
    doc.addPage('a4', 'portrait');
    drawHeader();
    drawTableHeader();
  };

  drawHeader();
  drawTableHeader();
  const rows = report.rows.length ? report.rows : [['Aucune donnée']];
  rows.forEach((row, rowIndex) => {
    const columnWidth = contentWidth / columns.length;
    const cells = columns.map((_, index) =>
      doc.splitTextToSize(String(row[index] ?? ''), Math.max(28, columnWidth - 12)),
    );
    const lineCount = Math.max(1, ...cells.map((cell) => cell.length));
    const rowHeight = Math.max(25, lineCount * 10 + 12);
    if (cursorY + rowHeight > pageHeight - 92) newPage();
    if (rowIndex % 2 === 1) {
      doc.setFillColor(252, 252, 253);
      doc.rect(margin, cursorY, contentWidth, rowHeight, 'F');
    }
    doc.setTextColor(...INK);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    cells.forEach((lines, index) => {
      doc.text(lines, margin + index * columnWidth + 6, cursorY + 14);
    });
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.4);
    doc.line(margin, cursorY + rowHeight, pageWidth - margin, cursorY + rowHeight);
    cursorY += rowHeight;
  });

  if (report.summary?.length) {
    const summaryHeight = report.summary.length * 22 + 34;
    if (cursorY + summaryHeight > pageHeight - 88) {
      doc.addPage('a4', 'portrait');
      drawHeader();
    }
    cursorY += 20;
    doc.setTextColor(...ACCENT);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Totaux', margin, cursorY);
    cursorY += 14;
    report.summary.forEach((item) => {
      doc.setTextColor(...MUTED);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(doc.splitTextToSize(item.label, contentWidth * 0.62), margin, cursorY + 10);
      doc.setTextColor(...INK);
      doc.setFont('helvetica', 'bold');
      doc.text(doc.splitTextToSize(item.value, contentWidth * 0.34), pageWidth - margin, cursorY + 10, { align: 'right' });
      doc.setDrawColor(...BORDER);
      doc.line(margin, cursorY + 16, pageWidth - margin, cursorY + 16);
      cursorY += 22;
    });
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...BORDER);
    doc.line(margin, pageHeight - 44, pageWidth - margin, pageHeight - 44);
    doc.setTextColor(...MUTED);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`VotesLab · ${CONTACT_PHONE}`, margin, pageHeight - 28);
    doc.text(`${page} / ${pageCount}`, pageWidth - margin, pageHeight - 28, { align: 'right' });
  }

  return doc;
}

export function downloadPdfReport(report: PdfReport): void {
  const filename = report.filename.replace(/\.csv$/i, '').replace(/\.pdf$/i, '');
  createPdfReport(report).save(`${filename || 'export-voteslab'}.pdf`);
}
