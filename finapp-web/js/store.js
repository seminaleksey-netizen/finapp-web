const CATEGORIES = [
  'Офис', 'Московская', 'Российская', 'Пущино', 'Бригадная',
  'Стоматологии', 'Бензин', 'Ларгус', 'Захаров',
  'Покупка картриджей', 'Заправка картриджей', 'Инструмент'
];

function monthRange(date) {
  const y = date.getFullYear(), m = date.getMonth();
  return [new Date(y, m, 1), new Date(y, m + 1, 1)];
}

function inMonth(tx, date) {
  const [s, e] = monthRange(date);
  return tx.date >= s.getTime() && tx.date < e.getTime();
}

// =SUMIF/SUMIFS
function sum(txs, { kind, payment, category, month }) {
  return txs
    .filter(t => !t.isOpening)
    .filter(t => (kind ? t.kind === kind : true))
    .filter(t => (payment ? t.payment === payment : true))
    .filter(t => (category ? t.category === category : true))
    .filter(t => (month ? inMonth(t, month) : true))
    .reduce((acc, t) => acc + t.amount, 0);
}

// Авто-перенос: всё строго до начала месяца
function openingBalance(txs, payment, month) {
  const start = monthRange(month)[0].getTime();
  return txs
    .filter(t => !t.isOpening && t.payment === payment && t.date < start)
    .reduce((acc, t) => acc + (t.kind === 'income' ? t.amount : -t.amount), 0);
}

function closingBalance(txs, payment, month) {
  const end = monthRange(month)[1].getTime();
  return txs
    .filter(t => !t.isOpening && t.payment === payment && t.date < end)
    .reduce((acc, t) => acc + (t.kind === 'income' ? t.amount : -t.amount), 0);
}

function monthTitle(date) {
  return date.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
    .replace(/^./, c => c.toUpperCase());
}

function fmt(n) {
  return n.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 });
}