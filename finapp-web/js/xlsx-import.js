const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь',
                'Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];

function parseDate(raw) {
  if (raw == null || raw === '') return null;
  if (raw instanceof Date) return raw;
  let s = String(raw).trim();
  if (s.includes(',')) s = s.split(',').pop().trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  const m2 = s.match(/^(\d{1,2})[.,](\d{1,2})\.(\d{4})/);
  if (m2) return new Date(+m3, +m2 - 1, +m[1]);
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

function parseAmount(raw) {
  if (raw == null || raw === '') return null;
  const n = parseFloat(String(raw).replace(/\s|\u00A0/g, '').replace(',', '.'));
  return isNaN(n) ? null : n;
}

async function importXLSX(file) {
  const data = await file.arrayBuffer();
  const wb = XLSX.read(data, { cellDates: true, raw: false });
  const txs = [];

  for (const sheetName of MONTHS) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });

    // пропускаем первые 3 служебные строки (индексы 0,1,2)
    for (let i = 3; i < rows.length; i++) {
      const r = rows[i];

      // Доход: B(1) дата, C(2) сумма, D(3) источник, E(4) на что, F(5) тип
      const incDate = parseDate(r[1]);
      const incAmount = parseAmount(r[2]);
      if (incDate && incAmount != null && (r[5] === 'Карта' || r[5] === 'Наличные')) {
        const source = String(r[3] || '');
        const isOpening = source.toLowerCase().includes('остаток');
        txs.push({
          id: crypto.randomUUID(),
          kind: 'income',
          date: incDate.getTime(),
          amount: incAmount,
          payment: r[5] === 'Карта' ? 'card' : 'cash',
          category: CATEGORIES.includes(source) ? source : 'Офис',
          note: isOpening ? `Остаток ${sheetName.toLowerCase()}` : (String(r[4] || '') || null),
          isOpening
        });
      }

      // Расход: H(7) дата, J(9) сумма, K(10) тип, L(11) куда
      const expDate = parseDate(r[7]);
      const expAmount = parseAmount(r[9]);
      if (expDate && expAmount != null && (r[10] === 'Карта' || r[10] === 'Наличные')) {
        const cat = String(r[11] || '');
        txs.push({
          id: crypto.randomUUID(),
          kind: 'expense',
          date: expDate.getTime(),
          receiptDate: parseDate(r[8])?.getTime() || null,
          amount: expAmount,
          payment: r[10] === 'Карта' ? 'card' : 'cash',
          category: CATEGORIES.includes(cat) ? cat : 'Офис',
          note: String(r[6] || '') || null,
          isOpening: false
        });
      }
    }
  }

  for (const t of txs) await addTx(t);
  return txs.length;
}