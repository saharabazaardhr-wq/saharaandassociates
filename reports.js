/* Sahara & Associates: PDF and print for the report pages (debtors, creditors, profit and loss, balance sheet,
   trial balance and the GST registers). They use the same rows as the CSV download, so the numbers always match. */
(function () {
  'use strict';
  const A = window.A, E = window.Engine, { esc, fmt, fdate } = A.u;
  const KEYS = ['debtors', 'creditors', 'pnl', 'bs', 'tb', 'tax-gst', 'tax-sreg', 'tax-preg', 'tax-hsn', 'tax-tds'];
  const META = {
    debtors: ['Sundry Debtors', () => 'Ageing by due date as on ' + fdate(A.asOf())],
    creditors: ['Sundry Creditors', () => 'Ageing by due date as on ' + fdate(A.asOf())],
    pnl: ['Profit & Loss Account', () => A.u.fyTxt() + ' (' + fdate(E.fyRange(A.ui.fy).from) + ' to ' + fdate(E.fyRange(A.ui.fy).to) + ')'],
    bs: ['Balance Sheet', () => 'As on ' + fdate(E.fyRange(A.ui.fy).to) + ' · ' + A.u.fyTxt()],
    tb: ['Trial Balance', () => A.u.fyTxt() + ' (' + fdate(E.fyRange(A.ui.fy).from) + ' to ' + fdate(E.fyRange(A.ui.fy).to) + ')'],
    'tax-gst': ['GST Summary', () => A.u.fyTxt()],
    'tax-sreg': ['Sales Register', () => A.u.fyTxt()],
    'tax-preg': ['Purchase Register', () => A.u.fyTxt()],
    'tax-hsn': ['HSN / SAC Summary', () => A.u.fyTxt()],
    'tax-tds': ['TDS Register', () => A.u.fyTxt()],
  };
  /** Lets other modules (insights.js) add a report that has its own CSV rows in A.csvExtra. */
  A.addReport = (k, title, sub) => { META[k] = [title, sub]; if (!KEYS.includes(k)) KEYS.push(k); };
  const isNum = (s) => /^-?\d+\.\d{2}$/.test(String(s));
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s));
  const SHOWN = (c) => (isNum(c) ? fmt(Number(c)) : isDate(c) ? fdate(c) : c == null ? '' : String(c));

  /** Header, body rows, which columns are numbers and which rows are bold, taken from the CSV rows. */
  function table(k) {
    const raw = A.csvFor(k).filter((r) => r && r.length);
    if (raw.length < 2) return null;
    const head = raw[0].map(String), body = raw.slice(1).map((r) => head.map((_, i) => SHOWN(r[i])));
    const right = head.map((_, i) => { const v = body.map((r) => r[i]).filter((x) => x !== ''); return v.length > 0 && v.filter((x) => /^-?[\d,]+\.\d{2}$/.test(x)).length >= v.length * 0.6; });
    const bold = body.map((r, n) => {
      const cells = raw[n + 1];
      if (cells.some((c) => /^(Total|Gross (profit|loss)|Net (profit|loss)|(Opening|Closing) cash)\b/i.test(String(c).trim()))) return true;
      return k === 'pnl' && String(cells[1]) === '' && String(cells[0]).trim() !== '' && !/^\s/.test(String(cells[0]));
    });
    return { head, body, right, bold };
  }
  const when = () => { const d = new Date(); return fdate(A.u.today()) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const fileName = (k) => 'Sahara_' + META[k][0].replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '_FY' + E.fyLabel(A.ui.fy) + '.pdf';

  A.reportPDF = async function (k) {
    const T = META[k] && table(k); if (!T) { A.toast('Is report mein abhi data nahi hai.', 'bad'); return; }
    try { await A.loadScript('lib/jspdf.umd.min.js'); await A.loadScript('lib/jspdf.plugin.autotable.min.js'); } catch (e) { A.toast('PDF tool load nahi hua. Print karke Save as PDF chunein.', 'bad'); return; }
    const c = A.S.company, t = A.S.tax || {}, ACC = [15, 76, 92], SOFT = [227, 237, 239], LINE = [201, 211, 214];
    const land = T.head.length > 6, doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: land ? 'landscape' : 'portrait' });
    const W = land ? 297 : 210, M = 12, txt = (s, x, y, o) => doc.text(String(s), x, y, o);
    doc.setFillColor(...ACC); doc.rect(0, 0, W, 3.2, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(...ACC); txt(c.legalName || c.name || '', M, 14);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(70); txt([t.gstin && 'GSTIN: ' + t.gstin, [c.city, c.state].filter(Boolean).join(', ')].filter(Boolean).join('   |   '), M, 19.5);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...ACC); txt(META[k][0].toUpperCase(), W - M, 14, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(70); txt(META[k][1](), W - M, 19.5, { align: 'right' });
    const cs = {}; T.right.forEach((r, i) => { if (r) cs[i] = { halign: 'right' }; });
    doc.autoTable({
      startY: 25, margin: { left: M, right: M, top: 14, bottom: 14 }, theme: 'grid', rowPageBreak: 'avoid',
      styles: { fontSize: land ? 8 : 8.6, cellPadding: 1.6, lineColor: LINE, lineWidth: 0.2, textColor: 20 }, headStyles: { fillColor: ACC, textColor: 255, fontStyle: 'bold' },
      head: [T.head], body: T.body, columnStyles: cs,
      didParseCell: (h) => { if (h.section === 'head' && T.right[h.column.index]) h.cell.styles.halign = 'right'; if (h.section === 'body' && T.bold[h.row.index]) { h.cell.styles.fontStyle = 'bold'; h.cell.styles.fillColor = SOFT; } },
      didDrawPage: () => { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(120); txt('Generated ' + when(), M, land ? 205 : 291); txt('Page ' + doc.internal.getCurrentPageInfo().pageNumber, W - M, land ? 205 : 291, { align: 'right' }); },
    });
    A.deliver(fileName(k), doc.output('blob'));
  };

  A.reportPrint = function (k) {
    const T = META[k] && table(k); if (!T) { A.toast('Is report mein abhi data nahi hai.', 'bad'); return; }
    const c = A.S.company, t = A.S.tax || {}, land = T.head.length > 6;
    const rows = T.body.map((r, n) => '<tr class="' + (T.bold[n] ? 'b' : '') + '">' + r.map((x, i) => '<td' + (T.right[i] ? ' class="n"' : '') + '>' + esc(x).replace(/^(\s+)/, (m) => '&nbsp;'.repeat(m.length)) + '</td>').join('') + '</tr>').join('');
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(META[k][0]) + '</title><style>@page{size:A4 ' + (land ? 'landscape' : 'portrait') + ';margin:12mm}body{font:11px/1.4 Arial,Helvetica,sans-serif;color:#111;margin:0}.top{display:flex;justify-content:space-between;gap:12px;border-top:4px solid #0f4c5c;padding-top:8px;margin-bottom:10px}h1{font-size:17px;margin:0;color:#0f4c5c}.co{color:#444;font-size:10.5px}.tt{text-align:right}.tt b{display:block;font-size:14px;color:#0f4c5c}table{width:100%;border-collapse:collapse}th{background:#0f4c5c;color:#fff;text-align:left;padding:5px 6px;font-size:10.5px}th.n{text-align:right}td{border:1px solid #c9d3d6;padding:3px 6px;vertical-align:top}.n{text-align:right;white-space:nowrap}tr.b td{background:#e3edef;font-weight:bold}tr{page-break-inside:avoid}.f{font-size:9.5px;color:#666;margin-top:8px}</style></head><body><div class="top"><div><h1>' + esc(c.legalName || c.name || '') + '</h1><div class="co">' + esc([t.gstin && 'GSTIN: ' + t.gstin, [c.city, c.state].filter(Boolean).join(', ')].filter(Boolean).join(' | ')) + '</div></div><div class="tt"><b>' + esc(META[k][0].toUpperCase()) + '</b>' + esc(META[k][1]()) + '</div></div><table><thead><tr>' + T.head.map((h, i) => '<th' + (T.right[i] ? ' class="n"' : '') + '>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table><div class="f">Generated ' + esc(when()) + '</div></body></html>';
    const fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:1100px;border:0';
    document.body.appendChild(fr); const w = fr.contentWindow.document; w.open(); w.write(html); w.close();
    setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { A.toast('Print yahan available nahi hai. Download PDF use karein.', 'bad'); } setTimeout(() => fr.remove(), 60000); }, 300);
  };

  /** The two buttons placed beside Download CSV on each report page. */
  A.repBtns = (k) => (META[k] ? '<button type="button" class="btn" data-act="repPdf" data-k="' + k + '">⬇ PDF</button><button type="button" class="btn" data-act="repPrint" data-k="' + k + '">🖨 Print</button>' : '');
  A.H.repPdf = (el) => A.reportPDF(el.dataset.k);
  A.H.repPrint = (el) => A.reportPrint(el.dataset.k);
  A.REPORT_KEYS = KEYS;
})();
