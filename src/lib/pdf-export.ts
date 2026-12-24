import { jsPDF } from 'jspdf';

export interface PdfReport {
  filename: string;
  title: string;
  columns: string[];
  rows: (string | number)[][];
  summary?: { label: string; value: string }[];
}

export function downloadPdfReport(report: PdfReport): void {
  const doc = new jsPDF({
    orientation: report.columns.length > 6 ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;
  const tableWidth = pageWidth - margin * 2;
  const exportDate = new Date().toLocaleString('fr-FR');

  const drawHeader = () => {
    doc.setFillColor(17, 19, 26);
    doc.rect(0, 0, pageWidth, 104, 'F');
    doc.setFillColor(113, 69, 232);
    doc.roundedRect(margin, 22, 38, 38, 10, 10, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('VL', margin + 19, 46, { align: 'center' });
    doc.setFontSize(18);
    doc.text('VotesLab', margin + 49, 47);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(exportDate, pageWidth - margin, 45, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(doc.splitTextToSize(report.title, tableWidth), margin, 84);
  };

  const drawFooter = (page: number, pageCount: number) => {
    doc.setDrawColor(225, 227, 233);
    doc.line(margin, pageHeight - 30, pageWidth - margin, pageHeight - 30);
    doc.setTextColor(105, 111, 124);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`VotesLab · Exporté le ${exportDate}`, margin, pageHeight - 16);
    doc.text(`${page} / ${pageCount}`, pageWidth - margin, pageHeight - 16, { align: 'right' });
  };

  drawHeader();
  let cursorY = 124;
  if (report.summary?.length) {
    const gap = 8;
    const cardWidth = (tableWidth - gap * (report.summary.length - 1)) / report.summary.length;
    for (const [index, item] of report.summary.entries()) {
      const x = margin + index * (cardWidth + gap);
      doc.setFillColor(247, 246, 251);
      doc.roundedRect(x, cursorY, cardWidth, 42, 7, 7, 'F');
      doc.setTextColor(105, 111, 124);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(doc.splitTextToSize(item.label, cardWidth - 14), x + 7, cursorY + 13);
      doc.setTextColor(23, 25, 35);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(doc.splitTextToSize(item.value, cardWidth - 14), x + 7, cursorY + 31);
    }
    cursorY += 56;
  }

  const columnWidth = tableWidth / report.columns.length;
  const drawTableHeader = () => {
    doc.setFillColor(113, 69, 232);
    doc.rect(margin, cursorY, tableWidth, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    report.columns.forEach((column, index) => {
      doc.text(doc.splitTextToSize(column, columnWidth - 10), margin + index * columnWidth + 5, cursorY + 16);
    });
    cursorY += 26;
  };
  drawTableHeader();

  const rows = report.rows.length ? report.rows : [['Aucune donnée']];
  rows.forEach((row, rowIndex) => {
    const cellLines = report.columns.map((_, columnIndex) =>
      doc.splitTextToSize(String(row[columnIndex] ?? ''), Math.max(24, columnWidth - 12)),
    );
    const lineCount = Math.max(1, ...cellLines.map((lines) => lines.length));
    const rowHeight = Math.max(24, lineCount * 10 + 10);
    if (cursorY + rowHeight > pageHeight - 42) {
      doc.addPage();
      drawHeader();
      cursorY = 124;
      drawTableHeader();
    }
    if (rowIndex % 2 === 0) {
      doc.setFillColor(248, 249, 251);
      doc.rect(margin, cursorY, tableWidth, rowHeight, 'F');
    }
    doc.setTextColor(35, 39, 49);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    cellLines.forEach((lines, columnIndex) => {
      doc.text(lines, margin + columnIndex * columnWidth + 5, cursorY + 14);
    });
    doc.setDrawColor(232, 234, 239);
    doc.line(margin, cursorY + rowHeight, pageWidth - margin, cursorY + rowHeight);
    cursorY += rowHeight;
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    drawFooter(page, pageCount);
  }

  const filename = report.filename.replace(/\.csv$/i, '').replace(/\.pdf$/i, '');
  doc.save(`${filename || 'export-voteslab'}.pdf`);
}
