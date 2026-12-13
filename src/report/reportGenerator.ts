import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { APP_NAME, APP_VERSION_NAME } from '../config/brand';
import { AnalysisResult, DashboardRecord } from '../types/analytics';
import { formatDateShort, formatNumber } from '../utils/formatters';

export async function exportDashboardToPng(
  containerEl: HTMLElement,
  fileName: string
): Promise<void> {
  const dataUrl = await toPng(containerEl, {
    backgroundColor: '#060B18',
    pixelRatio: 2,
    cacheBust: true,
    skipFonts: true,
    filter: (node) => {
      if (node instanceof HTMLElement && node.dataset.exportIgnore === 'true') {
        return false;
      }
      return true;
    },
  });

  const link = document.createElement('a');
  link.download = `${fileName.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase()}.png`;
  link.href = dataUrl;
  link.click();
}

interface CapturedChart {
  id: string;
  title: string;
  dataUrl: string;
  aspectRatio: number;
}

async function captureChartSnapshots(dashboard: DashboardRecord): Promise<CapturedChart[]> {
  const snapshots: CapturedChart[] = [];
  const chartWidgets = dashboard.widgets.filter((w) => w.type !== 'kpi' && w.type !== 'table');

  for (const w of chartWidgets) {
    const el = document.querySelector(`[data-widget-capture="${w.id}"]`) as HTMLElement | null;
    if (!el) continue;
    try {
      const rect = el.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) continue;
      const dataUrl = await toPng(el, {
        backgroundColor: '#0B1326',
        pixelRatio: 1.5,
        cacheBust: true,
        skipFonts: true,
      });
      snapshots.push({
        id: w.id,
        title: w.title,
        dataUrl,
        aspectRatio: rect.height / Math.max(rect.width, 1),
      });
    } catch {
      // Skip snapshot if element is offscreen or uncapturable
    }
  }

  return snapshots;
}

export async function exportDashboardToPdf(params: {
  dashboard: DashboardRecord;
  analysis: AnalysisResult;
}): Promise<void> {
  const { dashboard, analysis } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = margin;
    }
  };

  const drawSectionHeading = (title: string, subtitle?: string) => {
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin, y);
    y += 5;
    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(subtitle, margin, y);
      y += 4;
    }
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;
  };

  // --- Cover / Executive Banner ---
  doc.setFillColor(6, 11, 24);
  doc.rect(0, 0, pageWidth, 42, 'F');
  doc.setFillColor(59, 130, 246);
  doc.rect(0, 40.5, pageWidth, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(
    `${APP_NAME.toUpperCase()} ${APP_VERSION_NAME.toUpperCase()} ANALYTICAL REPORT`,
    margin,
    13
  );

  doc.setFontSize(18);
  doc.setTextColor(248, 250, 252);
  const titleLines = doc.splitTextToSize(dashboard.title, contentWidth);
  doc.text(titleLines.slice(0, 2), margin, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  const metaLine = `Dataset: ${dashboard.datasetName}  |  ${analysis.totalRows.toLocaleString()} rows  |  ${analysis.columns.length} columns  |  Generated ${formatDateShort(new Date().toISOString())}`;
  doc.text(metaLine, margin, 35);

  y = 52;

  // --- 1. Executive KPI Summary ---
  if (analysis.kpis.length > 0) {
    drawSectionHeading(
      'Executive Summary & Headline KPIs',
      `Analyzed across ${analysis.sampledRowsCount.toLocaleString()} retained rows (${analysis.quality.completenessPercent}% cell completeness)`
    );

    const colW = (contentWidth - 6) / 2;
    analysis.kpis.slice(0, 4).forEach((kpi, idx) => {
      const colIdx = idx % 2;
      if (colIdx === 0 && idx > 0) y += 22;
      if (colIdx === 0) ensureSpace(22);

      const x = margin + colIdx * (colW + 6);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, y, colW, 19, 2, 2, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(kpi.title, x + 4, y + 6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      doc.text(formatNumber(kpi.value, kpi.format), x + 4, y + 12.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(kpi.subtitle, x + 4, y + 17);
    });
    y += 26;
  }

  // --- 2. Data Quality Assessment (if issues or metrics apply) ---
  drawSectionHeading(
    'Data Quality & Schema Overview',
    `${analysis.measures.length} numeric measures · ${analysis.dimensions.length} dimensions · ${analysis.dateColumns.length} date fields`
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Completeness: ${analysis.quality.completenessPercent}%   |   Duplicate Rows: ${analysis.quality.duplicateRowCount.toLocaleString()} (${analysis.quality.duplicateRowPercent}%)`,
    margin,
    y
  );
  y += 6;

  if (analysis.quality.issues.length > 0) {
    analysis.quality.issues.slice(0, 6).forEach((issue) => {
      ensureSpace(12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(
        issue.severity === 'error' ? 185 : issue.severity === 'warning' ? 180 : 30,
        issue.severity === 'error' ? 28 : issue.severity === 'warning' ? 83 : 64,
        issue.severity === 'error' ? 28 : issue.severity === 'warning' ? 9 : 175
      );
      doc.text(`[${issue.severity.toUpperCase()}] ${issue.title}`, margin, y);
      y += 4;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const lines = doc.splitTextToSize(issue.description, contentWidth);
      doc.text(lines, margin, y);
      y += lines.length * 4 + 2;
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(21, 128, 61);
    doc.text('No missing-value, duplicate, or constant-column anomalies detected.', margin, y);
    y += 7;
  }
  y += 4;

  // --- 3. Statistical Summary (skipped if no numeric measures) ---
  if (analysis.statistics.length > 0) {
    drawSectionHeading(
      'Numeric Measure Statistics',
      'Mean, median, standard deviation, range, and IQR outlier counts'
    );

    const headers = ['Column', 'Mean', 'Median', 'Std Dev', 'Min', 'Max', 'Outliers'];
    const colWidths = [46, 23, 23, 23, 22, 23, 18];

    ensureSpace(12);
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    let cx = margin + 2;
    headers.forEach((h, i) => {
      doc.text(h, cx, y + 4.8);
      cx += colWidths[i];
    });
    y += 8;

    analysis.statistics.slice(0, 12).forEach((s, rowIdx) => {
      ensureSpace(7);
      if (rowIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y - 1, contentWidth, 6.5, 'F');
      }
      const fmt = s.isCurrency ? 'currency' : s.isPercentage ? 'percent' : 'compact';
      const cells = [
        s.column.slice(0, 22),
        formatNumber(s.mean, fmt),
        formatNumber(s.median, fmt),
        formatNumber(s.stdDev, fmt),
        formatNumber(s.min, fmt),
        formatNumber(s.max, fmt),
        String(s.outlierCount),
      ];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(51, 65, 85);
      let rx = margin + 2;
      cells.forEach((val, i) => {
        doc.text(val, rx, y + 3.5);
        rx += colWidths[i];
      });
      y += 6.5;
    });
    y += 6;
  }

  // --- 4. Correlations (skipped if < 2 measures or no notable pairs) ---
  if (analysis.correlations.strongPairs.length > 0) {
    drawSectionHeading(
      'Key Measure Correlations',
      'Statistically meaningful Pearson relationships (|r| >= 0.40)'
    );

    analysis.correlations.strongPairs.slice(0, 6).forEach((pair) => {
      ensureSpace(8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text(
        `${pair.colA}  <->  ${pair.colB}:   r = ${pair.r.toFixed(3)} (${pair.strength} ${pair.direction})`,
        margin,
        y
      );
      y += 5.5;
    });
    y += 5;
  }

  // --- 5. Dashboard Charts (visual snapshots) ---
  const snapshots = await captureChartSnapshots(dashboard);
  if (snapshots.length > 0) {
    doc.addPage();
    y = margin;
    drawSectionHeading(
      'Dashboard Visualizations',
      `${snapshots.length} interactive chart views captured from the active workspace`
    );

    for (let i = 0; i < snapshots.length; i += 2) {
      const left = snapshots[i];
      const right = snapshots[i + 1];
      const cardW = right ? (contentWidth - 6) / 2 : contentWidth * 0.72;
      const cardHLeft = Math.min(72, Math.max(46, cardW * left.aspectRatio));
      const cardHRight = right ? Math.min(72, Math.max(46, cardW * right.aspectRatio)) : 0;
      const rowH = Math.max(cardHLeft, cardHRight);

      ensureSpace(rowH + 14);

      doc.setFillColor(11, 19, 38);
      doc.roundedRect(margin, y, cardW, cardHLeft + 8, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(226, 232, 240);
      doc.text(left.title.slice(0, 42), margin + 3, y + 5);
      doc.addImage(left.dataUrl, 'PNG', margin + 1.5, y + 7, cardW - 3, cardHLeft - 1);

      if (right) {
        const rx = margin + cardW + 6;
        doc.setFillColor(11, 19, 38);
        doc.roundedRect(rx, y, cardW, cardHRight + 8, 2, 2, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(226, 232, 240);
        doc.text(right.title.slice(0, 42), rx + 3, y + 5);
        doc.addImage(right.dataUrl, 'PNG', rx + 1.5, y + 7, cardW - 3, cardHRight - 1);
      }

      y += rowH + 13;
    }
  }

  // --- 6. Written Insights & Recommendations ---
  if (analysis.insights.length > 0) {
    drawSectionHeading('Analytical Insights', 'Automated observations from statistical profiling');
    analysis.insights.forEach((ins) => {
      ensureSpace(15);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${ins.title}${ins.metricRef ? ` (${ins.metricRef})` : ''}`, margin, y);
      y += 4.2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(71, 85, 105);
      const lines = doc.splitTextToSize(ins.description, contentWidth);
      doc.text(lines, margin, y);
      y += lines.length * 4.2 + 3.5;
    });
    y += 3;
  }

  if (analysis.recommendations.length > 0) {
    drawSectionHeading('Recommendations & Follow-Up Questions');
    analysis.recommendations.forEach((rec) => {
      ensureSpace(16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 64, 175);
      doc.text(`[${rec.priority.toUpperCase()}] ${rec.title}`, margin, y);
      y += 4.2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(51, 65, 85);
      const lines = doc.splitTextToSize(`${rec.action} ${rec.rationale}`, contentWidth);
      doc.text(lines, margin, y);
      y += lines.length * 4.2 + 3;
    });

    if (analysis.questions.length > 0) {
      y += 2;
      ensureSpace(16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text('Suggested Follow-Up Questions', margin, y);
      y += 5;
      analysis.questions.forEach((q, idx) => {
        ensureSpace(9);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(71, 85, 105);
        const lines = doc.splitTextToSize(`${idx + 1}. ${q}`, contentWidth);
        doc.text(lines, margin, y);
        y += lines.length * 4.2 + 1.5;
      });
    }
  }

  // Add page footers
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`${APP_NAME} ${APP_VERSION_NAME} · Local Analytics Report`, margin, pageHeight - 8);
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin - 20, pageHeight - 8);
  }

  const safeName = dashboard.title.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase();
  doc.save(`${safeName}_report.pdf`);
}
