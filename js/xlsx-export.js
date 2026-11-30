async function exportXLSX(year) {
  const txs = await allTx();
  const categories = await getAllCategories();
  const wb = XLSX.utils.book_new();

  // Лист «Годовой»
  const annual = [];
  annual.push(['', 'Карта', 'Доход', 'Расход', '', 'Наличные', 'Доход', 'Расход']);
  const jan1 = new Date(year, 0, 1);
  annual.push(['Остаток ' + (year - 1),
    '', openingBalance(txs, 'card', jan1), '',
    '', '', openingBalance(txs, 'cash', jan1), '']);
  let tCI = 0, tCO = 0, tNI = 0, tNO = 0;
  for (let m = 0; m < 12; m++) {
    const d = new Date(year, m, 1);
    const cIn = sum(txs, { kind: 'income', payment: 'card', month: d });
    const cOut = sum(txs, { kind: 'expense', payment: 'card', month: d });
    const nIn = sum(txs, { kind: 'income', payment: 'cash', month: d });
    const nOut = sum(txs, { kind: 'expense', payment: 'cash', month: d });
    tCI += cIn; tCO += cOut; tNI += nIn; tNO += nOut;
    annual.push([monthTitle(d), '', cIn, cOut, monthTitle(d), '', nIn, nOut]);
  }
  annual.push(['', 'Итого', tCI, tCO, '', 'Итого', tNI, tNO]);
  annual.push(['', 'Доход-Расход', tCI - tCO, '', '', 'Доход-Расход', tNI - tNO, '']);

  // Разбивка по категориям
  annual.push([]);
  annual.push(['', 'Категория', 'Карта', 'Наличные', 'Всего']);
  for (const cat of categories) {
    let c = 0, n = 0;
    for (let m = 0; m < 12; m++) {
      const d = new Date(year, m, 1);
      c += sum(txs, { kind: 'expense', payment: 'card', category: cat, month: d });
      n += sum(txs, { kind: 'expense', payment: 'cash', category: cat, month: d });
    }
    if (c + n > 0) annual.push(['', cat, c, n, c + n]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(annual), 'Годовой');

  // Месячные листы
  for (let m = 0; m < 12; m++) {
    const d = new Date(year, m, 1);
    const monthTxs = txs.filter(t => inMonth(t, d) && !t.isOpening);
    const aoa = [['ДОХОД'], ['Дата', 'Сумма', 'Где получено', 'На что', 'Тип оплаты']];
    monthTxs.filter(t => t.kind === 'income').forEach(t => {
      aoa.push([new Date(t.date).toLocaleDateString('ru-RU'),
        t.amount, t.category, t.note || '', t.payment === 'card' ? 'Карта' : 'Наличные']);
    });
    aoa.push([]);
    aoa.push(['РАСХОД'], ['Дата', 'Дата чека', 'Сумма', 'Тип оплаты', 'Куда', 'Примечание']);
    monthTxs.filter(t => t.kind === 'expense').forEach(t => {
      aoa.push([new Date(t.date).toLocaleDateString('ru-RU'),
        t.receiptDate ? new Date(t.receiptDate).toLocaleDateString('ru-RU') : '',
        t.amount, t.payment === 'card' ? 'Карта' : 'Наличные', t.category, t.note || '']);
    });
    aoa.push([]);
    aoa.push(['Остаток на начало — карта', openingBalance(txs, 'card', d)]);
    aoa.push(['Остаток на начало — наличные', openingBalance(txs, 'cash', d)]);
    aoa.push(['Остаток на конец — карта', closingBalance(txs, 'card', d)]);
    aoa.push(['Остаток на конец — наличные', closingBalance(txs, 'cash', d)]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), MONTHS[m]);
  }

  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  downloadBlob(new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  }), `Финансовый_отчет_${year}.xlsx`);
}

function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}