let currentMonth = new Date();
let activeTab = 'dashboard';
let cacheTxs = [];
let categories = [];

document.addEventListener('DOMContentLoaded', async () => {
  await openDB();
  await seedCategoriesIfEmpty();
  await refresh();
  bindUI();
});

async function refresh() {
  cacheTxs = await allTx();
  categories = await getAllCategories();
  document.getElementById('monthTitle').textContent = monthTitle(currentMonth);
  render();
}

function bindUI() {
  document.getElementById('prevMonth').onclick = () => shift(-1);
  document.getElementById('nextMonth').onclick = () => shift(1);
  document.querySelectorAll('.tabs button').forEach(b => {
    b.onclick = () => {
      activeTab = b.dataset.tab;
      document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('active', x === b));
      render();
    };
  });

  const dlg = document.getElementById('addDialog');
  document.getElementById('fab').onclick = () => {
    const f = document.getElementById('addForm');
    f.reset();
    f.date.value = new Date().toISOString().slice(0, 10);
    fillCategories();
    dlg.showModal();
  };
  document.getElementById('addForm').addEventListener('submit', async e => {
    if (e.submitter?.value === 'cancel') return;
    e.preventDefault();
    const f = e.target;
    const amount = parseAmount(f.amount.value);
    if (amount == null) return;
    await addTx({
      id: crypto.randomUUID(),
      kind: f.kind.value,
      date: new Date(f.date.value).getTime(),
      amount,
      payment: f.payment.value,
      category: f.category.value,
      note: f.note.value || null,
      isOpening: false
    });
    dlg.close();
    await refresh();
  });
}

function shift(n) {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + n, 1);
  refresh();
}

function fillCategories() {
  const s = document.getElementById('categorySelect');
  if (!s) return;
  s.innerHTML = categories.map(c => `<option value="${c}">${c}</option>`).join('');
}

function render() {
  const v = document.getElementById('view');
  if (activeTab === 'dashboard') v.innerHTML = renderDashboard();
  else if (activeTab === 'transactions') v.innerHTML = renderTransactions();
  else if (activeTab === 'categories') v.innerHTML = renderCategories();
  else v.innerHTML = renderData();

  // перезапуск анимации появления
  v.style.animation = 'none';
  void v.offsetWidth;
  v.style.animation = '';

  bindViewEvents();
}

/* ---------- Сводка ---------- */
function renderDashboard() {
  const m = currentMonth;
  const cardOpen = openingBalance(cacheTxs, 'card', m);
  const cashOpen = openingBalance(cacheTxs, 'cash', m);
  const cardClose = closingBalance(cacheTxs, 'card', m);
  const cashClose = closingBalance(cacheTxs, 'cash', m);
  return `
    <section class="cards">
      <div class="card blue">
        <div class="label">Карта</div>
        <div class="value">${fmt(cardClose)}</div>
        <div class="sub">на начало: ${fmt(cardOpen)}</div>
      </div>
      <div class="card green">
        <div class="label">Наличные</div>
        <div class="value">${fmt(cashClose)}</div>
        <div class="sub">на начало: ${fmt(cashOpen)}</div>
      </div>
    </section>
    <section class="block">
      <h2>Обороты за месяц</h2>
      ${row('Доход карта', sum(cacheTxs, {kind:'income', payment:'card', month:m}), 'in')}
      ${row('Расход карта', sum(cacheTxs, {kind:'expense', payment:'card', month:m}), 'out')}
      ${row('Доход наличные', sum(cacheTxs, {kind:'income', payment:'cash', month:m}), 'in')}
      ${row('Расход наличные', sum(cacheTxs, {kind:'expense', payment:'cash', month:m}), 'out')}
    </section>
  `;
}

function row(label, value, cls) {
  return `<div class="row"><span>${label}</span><span class="${cls}">${fmt(value)}</span></div>`;
}

/* ---------- Операции ---------- */
function renderTransactions() {
  const list = cacheTxs.filter(t => inMonth(t, currentMonth) && !t.isOpening)
    .sort((a, b) => b.date - a.date);
  return `<section class="block">
    <h2>${list.length} операций</h2>
    ${list.map(t => `
      <div class="row tx">
        <div>
          <div class="strong">${t.category}</div>
          <div class="sub">${new Date(t.date).toLocaleDateString('ru-RU')} · ${t.payment === 'card' ? 'Карта' : 'Наличные'}</div>
          ${t.note ? `<div class="note">${t.note}</div>` : ''}
        </div>
        <div class="${t.kind === 'income' ? 'in' : 'out'}">${t.kind === 'income' ? '+' : '−'}${fmt(t.amount)}
          <button class="del" data-id="${t.id}" aria-label="Удалить">✕</button>
        </div>
      </div>
    `).join('') || '<p class="sub">Нет операций</p>'}
  </section>`;
}

/* ---------- Категории (с управлением) ---------- */
function renderCategories() {
  const data = categories.map(c => [
    c,
    sum(cacheTxs, {kind:'expense', payment:'card', category:c, month:currentMonth}) +
    sum(cacheTxs, {kind:'expense', payment:'cash', category:c, month:currentMonth})
  ]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...data.map(d => d[1]), 1);

  return `
    <section class="block">
      <h2>Управление категориями</h2>
      <div class="cat-form">
        <input id="newCatInput" placeholder="Новая категория" />
        <button id="addCatBtn" class="btn small">Добавить</button>
      </div>
      <div class="cat-list">
        ${categories.length === 0
          ? '<p class="sub">Нет категорий. Добавьте первую.</p>'
          : categories.map(c => `
            <div class="cat-item">
              <span class="cat-name">${c}</span>
              <div class="cat-actions">
                <button class="edit-cat" data-name="${c}" title="Переименовать">✎</button>
                <button class="del-cat" data-name="${c}" title="Удалить">✕</button>
              </div>
            </div>
          `).join('')}
      </div>
    </section>

    <section class="block">
      <h2>Расходы по категориям</h2>
      ${data.length
        ? data.map(([name, v]) => `
          <div class="bar-row">
            <div class="bar-label">${name}</div>
            <div class="bar"><div style="width:${(v/max*100).toFixed(1)}%"></div></div>
            <div class="bar-value">${fmt(v)}</div>
          </div>
        `).join('')
        : '<p class="sub">Нет расходов</p>'}
    </section>
  `;
}

/* ---------- Данные ---------- */
function renderData() {
  const y = currentMonth.getFullYear();
  return `<section class="block">
    <h2>Импорт / экспорт</h2>
    <p class="sub">Импорт заменит все текущие данные.</p>
    <label class="btn-file">Импорт .xlsx
      <input type="file" id="fileInput" accept=".xlsx" hidden />
    </label>
    <button id="exportBtn" class="btn">Экспорт .xlsx за ${y} год</button>
    <button id="clearBtn" class="btn danger">Очистить все данные</button>
  </section>`;
}

/* ---------- Обработчики ---------- */
function bindViewEvents() {
  document.querySelectorAll('.del').forEach(b => {
    b.onclick = async e => {
      e.stopPropagation();
      if (!confirm('Удалить операцию?')) return;
      await deleteTx(b.dataset.id);
      await refresh();
    };
  });

  // добавление категории
  const addBtn = document.getElementById('addCatBtn');
  if (addBtn) addBtn.onclick = async () => {
    const input = document.getElementById('newCatInput');
    const name = input.value.trim();
    if (!name) return;
    if (categories.includes(name)) { alert('Такая категория уже есть'); return; }
    await addCategory(name);
    await refresh();
  };

  // переименование
  document.querySelectorAll('.edit-cat').forEach(b => {
    b.onclick = async () => {
      const oldName = b.dataset.name;
      const newName = prompt(`Новое имя категории «${oldName}»:`, oldName);
      if (newName == null) return;
      const trimmed = newName.trim();
      if (!trimmed || trimmed === oldName) return;
      try {
        await renameCategory(oldName, trimmed);
        await refresh();
      } catch (e) {
        alert(e.message);
      }
    };
  });

  // удаление
  document.querySelectorAll('.del-cat').forEach(b => {
    b.onclick = async () => {
      const name = b.dataset.name;
      const used = cacheTxs.some(t => t.category === name);
      const msg = used
        ? `Категория «${name}» используется. Все операции с ней перейдут в «Офис». Удалить?`
        : `Удалить категорию «${name}»?`;
      if (!confirm(msg)) return;
      await deleteCategorySafe(name);
      await refresh();
    };
  });

  // импорт
  const fi = document.getElementById('fileInput');
  if (fi) fi.onchange = async () => {
    if (!fi.files[0]) return;
    if (!confirm('Импорт заменит все текущие данные. Продолжить?')) return;
    await clearAllTx();
    const n = await importXLSX(fi.files[0]);
    alert(`Импортировано операций: ${n}`);
    await refresh();
  };

  // экспорт
  const eb = document.getElementById('exportBtn');
  if (eb) eb.onclick = () => exportXLSX(currentMonth.getFullYear());

  // очистка
  const cb = document.getElementById('clearBtn');
  if (cb) cb.onclick = async () => {
    if (!confirm('Удалить все операции? Категории сохранятся.')) return;
    await clearAllTx();
    await refresh();
  };
}
