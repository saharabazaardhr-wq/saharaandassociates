/* Sahara & Associates: party statement (account statement) as PDF, print and WhatsApp message.
   Uses the same ledger shown on the Party Ledger page. */
(function () {
  'use strict';
  const A = window.A, E = window.Engine, { r2, num } = E, { esc, fmt, fdate } = A.u;
  const dcTxt = (b) => (Math.abs(b) < 0.005 ? '0.00' : fmt(Math.abs(b)) + (b > 0 ? ' Dr' : ' Cr'));
  const waNumber = (ph) => { let d = String(ph || '').replace(/\D/g, ''); if (d.length > 10 && d.startsWith('0')) d = d.replace(/^0+/, ''); if (d.length === 10) d = '91' + d; return d.length >= 11 ? d : ''; };

  /** Everything a statement needs, for the ledger chosen on the Party Ledger page. */
  function stmt() {
    const S = A.S, L = A.ui.led, key = L.key;
    if (!key) return null;
    const led = E.ledger(S, A.idx, key, L.from, L.to);
    const p = key[0] === 'p' ? A.idx.partyById.get(key.slice(2)) : null;
    return { S, c: S.company, t: S.tax || {}, key, from: L.from, to: L.to, led, p, name: E.nameOf(A.idx, key) };
  }
  const meaning = (d) => {
    const b = d.led.closing;
    if (Math.abs(b) < 0.005) return 'Nil balance. Nothing is due either way.';
    if (!d.p) return '';
    return b > 0 ? 'Amount due from ' + d.p.name + ' to ' + (d.c.name || 'us') + ': Rs. ' + fmt(b) : 'Amount payable by ' + (d.c.name || 'us') + ' to ' + d.p.name + ': Rs. ' + fmt(-b);
  };
  const fileName = (d, ext) => 'Statement_' + d.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '_' + d.from + '_to_' + d.to + '.' + ext;
  const bankLine = (c) => [c.bankName, c.branch, c.bankAcc && 'A/c no: ' + c.bankAcc, c.ifsc && 'IFSC: ' + c.ifsc, c.upi && 'UPI: ' + c.upi].filter(Boolean).join('  |  ');

  // ---------- PDF ----------
  A.statementPDF = async function () {
    const d = stmt(); if (!d) { A.toast('Choose a party or ledger first.', 'bad'); return; }
    try { await A.loadScript('lib/jspdf.umd.min.js'); await A.loadScript('lib/jspdf.plugin.autotable.min.js'); } catch (e) { A.toast('The PDF tool did not load. Use Print and choose Save as PDF.', 'bad'); return; }
    const { c, t, p, led } = d, ACC = [15, 76, 92], SOFT = [227, 237, 239], LINE = [201, 211, 214], W = 210, M = 12;
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    const txt = (s, x, y, o) => doc.text(String(s), x, y, o);
    doc.setFillColor(...ACC); doc.rect(0, 0, W, 3.2, 'F');
    let y = 14; doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(...ACC); txt(c.legalName || c.name || '', M, y + 2);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(70);
    const info = [[c.address, [c.city, c.state, c.pin].filter(Boolean).join(', ')].filter(Boolean).join(', '), [c.phone && 'Phone: ' + c.phone, c.email].filter(Boolean).join('   |   '), t.gstin && 'GSTIN: ' + t.gstin].filter(Boolean);
    let iy = y + 7; info.forEach((l) => doc.splitTextToSize(l, 120).forEach((x) => { txt(x, M, iy); iy += 4; }));
    doc.setFillColor(...ACC); doc.roundedRect(W - M - 62, y - 3, 62, 14, 1.2, 1.2, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); txt('STATEMENT OF ACCOUNT', W - M - 31, y + 3.6, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); txt(fdate(d.from) + ' to ' + fdate(d.to), W - M - 31, y + 8, { align: 'center' });
    y = Math.max(iy, y + 14) + 3;
    // party box
    const lines = [{ s: d.name, b: 1 }]; if (p) { [p.address, [p.city, p.state, p.pin].filter(Boolean).join(', '), p.gstin && 'GSTIN: ' + p.gstin, p.phone && 'Phone: ' + p.phone].filter(Boolean).forEach((s) => lines.push({ s })); }
    const bh = 8 + lines.length * 4.4; doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.rect(M, y, W - 2 * M, bh);
    doc.setFillColor(...SOFT); doc.rect(M, y, W - 2 * M, 5.6, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...ACC); txt(p ? 'ACCOUNT OF' : 'LEDGER', M + 3, y + 3.9);
    lines.forEach((l, i) => { doc.setFont('helvetica', l.b ? 'bold' : 'normal'); doc.setFontSize(l.b ? 10 : 8.8); doc.setTextColor(l.b ? 20 : 60); txt(l.s, M + 3, y + 10.4 + i * 4.4); });
    y += bh + 4;
    const body = [[fdate(d.from), 'Opening balance', '', '', '', dcTxt(led.opening)]].concat(led.rows.map((r) => [fdate(r.date), r.particulars + (r.narration ? '\n' + r.narration : ''), E.TYPE_LABEL[r.type] + ' ' + r.no, r.dr ? fmt(r.dr) : '', r.cr ? fmt(r.cr) : '', dcTxt(r.bal)]));
    doc.autoTable({
      startY: y, margin: { left: M, right: M, top: 14 }, theme: 'grid', rowPageBreak: 'avoid',
      styles: { fontSize: 8.3, cellPadding: 1.6, lineColor: LINE, lineWidth: 0.2, textColor: 20 }, headStyles: { fillColor: ACC, textColor: 255, fontStyle: 'bold' },
      head: [['Date', 'Particulars', 'Voucher', 'Debit', 'Credit', 'Balance']], body,
      foot: [['', 'Total / Closing balance', '', fmt(led.dr), fmt(led.cr), dcTxt(led.closing)]], showFoot: 'lastPage', footStyles: { fillColor: SOFT, textColor: 20, fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 20 }, 2: { cellWidth: 36 }, 3: { halign: 'right', cellWidth: 24 }, 4: { halign: 'right', cellWidth: 24 }, 5: { halign: 'right', cellWidth: 28 } },
      didParseCell: (h) => { if ((h.section === 'head' || h.section === 'foot') && h.column.index >= 3) h.cell.styles.halign = 'right'; if (h.section === 'body' && h.row.index === 0) h.cell.styles.fontStyle = 'italic'; },
      didDrawPage: () => { const n = doc.internal.getNumberOfPages(); doc.setFontSize(7.5); doc.setTextColor(120); txt('Page ' + doc.internal.getCurrentPageInfo().pageNumber, W - M, 291, { align: 'right' }); },
    });
    y = doc.lastAutoTable.finalY + 6; if (y > 262) { doc.addPage(); y = 16; }
    const m = meaning(d); if (m) { doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...ACC); doc.splitTextToSize(m, W - 2 * M).forEach((l) => { txt(l, M, y); y += 5; }); y += 1; }
    const bank = p && led.closing > 0.004 ? bankLine(c) : '';
    if (bank) { doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(60); txt('Pay to:', M, y); doc.setFont('helvetica', 'normal'); doc.splitTextToSize(bank, W - 2 * M - 14).forEach((l, i) => txt(l, M + 14, y + i * 4)); y += 6; }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(110); txt('This is a computer generated statement. Please report any difference within 7 days.', M, y + 2);
    A.deliver(fileName(d, 'pdf'), doc.output('blob'));
  };

  // ---------- print ----------
  A.statementPrint = function () {
    const d = stmt(); if (!d) { A.toast('Choose a party or ledger first.', 'bad'); return; }
    const { c, t, p, led } = d;
    const rows = led.rows.map((r) => '<tr><td>' + fdate(r.date) + '</td><td>' + esc(r.particulars) + (r.narration ? '<div class="s">' + esc(r.narration) + '</div>' : '') + '</td><td>' + esc(E.TYPE_LABEL[r.type] + ' ' + r.no) + '</td><td class="n">' + (r.dr ? fmt(r.dr) : '') + '</td><td class="n">' + (r.cr ? fmt(r.cr) : '') + '</td><td class="n">' + dcTxt(r.bal) + '</td></tr>').join('');
    const addr = p ? [p.address, [p.city, p.state, p.pin].filter(Boolean).join(', '), p.gstin && 'GSTIN: ' + p.gstin, p.phone && 'Phone: ' + p.phone].filter(Boolean).map(esc).join('<br>') : '';
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(fileName(d, 'pdf').replace('.pdf', '')) + '</title><style>@page{size:A4;margin:12mm}body{font:12px/1.45 Arial,Helvetica,sans-serif;color:#111;margin:0}h1{font-size:18px;margin:0;color:#0f4c5c}.top{display:flex;justify-content:space-between;gap:12px;border-top:4px solid #0f4c5c;padding-top:8px}.co{font-size:11px;color:#444}.tt{text-align:right}.tt b{display:block;font-size:15px;color:#0f4c5c}.box{border:1px solid #c9d3d6;margin:10px 0;padding:6px 8px}.box b{font-size:13px}table{width:100%;border-collapse:collapse}th{background:#0f4c5c;color:#fff;text-align:left;padding:5px 6px;font-size:11px}td{border:1px solid #c9d3d6;padding:4px 6px;vertical-align:top}.n{text-align:right;white-space:nowrap}th.n{text-align:right}.s{font-size:10px;color:#666}tfoot td{background:#e3edef;font-weight:bold}tr{page-break-inside:avoid}.m{margin:10px 0;font-weight:bold;color:#0f4c5c;font-size:13px}.f{font-size:10px;color:#666;margin-top:6px}</style></head><body>'
      + '<div class="top"><div><h1>' + esc(c.legalName || c.name || '') + '</h1><div class="co">' + [[c.address, [c.city, c.state, c.pin].filter(Boolean).join(', ')].filter(Boolean).join(', '), [c.phone && 'Phone: ' + c.phone, c.email].filter(Boolean).join(' | '), t.gstin && 'GSTIN: ' + t.gstin].filter(Boolean).map(esc).join('<br>') + '</div></div><div class="tt"><b>STATEMENT OF ACCOUNT</b>' + fdate(d.from) + ' to ' + fdate(d.to) + '</div></div>'
      + '<div class="box"><b>' + esc(d.name) + '</b>' + (addr ? '<br>' + addr : '') + '</div>'
      + '<table><thead><tr><th>Date</th><th>Particulars</th><th>Voucher</th><th class="n">Debit</th><th class="n">Credit</th><th class="n">Balance</th></tr></thead><tbody><tr><td>' + fdate(d.from) + '</td><td colspan="4"><i>Opening balance</i></td><td class="n">' + dcTxt(led.opening) + '</td></tr>' + rows + '</tbody><tfoot><tr><td></td><td colspan="2">Total / Closing balance</td><td class="n">' + fmt(led.dr) + '</td><td class="n">' + fmt(led.cr) + '</td><td class="n">' + dcTxt(led.closing) + '</td></tr></tfoot></table>'
      + (meaning(d) ? '<div class="m">' + esc(meaning(d)) + '</div>' : '') + (p && led.closing > 0.004 && bankLine(c) ? '<div class="f"><b>Pay to:</b> ' + esc(bankLine(c)) + '</div>' : '') + '<div class="f">This is a computer generated statement. Please report any difference within 7 days.</div></body></html>';
    const fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;height:1100px;border:0';
    document.body.appendChild(fr); const w = fr.contentWindow.document; w.open(); w.write(html); w.close();
    setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { A.toast('Print is not available here. Use Download PDF.', 'bad'); } setTimeout(() => fr.remove(), 60000); }, 300);
  };

  // ---------- WhatsApp ----------
  function waText(d) {
    const { c, p, led } = d; const cn = c.name || 'Us';
    let m = 'Dear ' + (p ? p.name : d.name) + ',\nPlease find the statement of account from ' + cn + ' (' + fdate(d.from) + ' to ' + fdate(d.to) + ').\n';
    m += Math.abs(led.closing) < 0.005 ? 'Closing balance: nil.' : 'Closing balance: Rs. ' + fmt(Math.abs(led.closing)) + (led.closing > 0 ? ' (payable by you).' : ' (payable to you).');
    if (led.closing > 0.004 && c.upi) m += '\nUPI: ' + c.upi;
    return m + '\nThe PDF statement is sent separately. Please tell us if you find any difference.\nThank you,\n' + cn;
  }
  A.statementWhatsApp = async function () {
    const d = stmt(); if (!d) { A.toast('Choose a party first.', 'bad'); return; }
    if (!d.p) { A.toast('WhatsApp works only for a party statement. Choose a party above.', 'bad'); return; }
    const wa = waNumber(d.p.phone);
    if (!wa) A.toast('This party has no phone number. You will need to choose the contact in WhatsApp yourself.');
    await A.statementPDF();
    window.open('https://wa.me/' + wa + '?text=' + encodeURIComponent(waText(d)), '_blank', 'noopener');
    A.toast('The PDF has been downloaded. Attach it in WhatsApp and send it.');
  };

  // ---------- buttons ----------
  A.H.ledPdf = () => A.statementPDF();
  A.H.ledPrint = () => A.statementPrint();
  A.H.ledWa = () => A.statementWhatsApp();
  A.H.partyStatement = (el) => { const L = A.ui.led, r = E.fyRange(A.ui.fy); L.key = 'p:' + el.dataset.id; L.from = r.from; L.to = r.to; L.fy = A.ui.fy; return A.statementPDF(); };
})();
