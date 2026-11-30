const DB_NAME = 'finapp';
const DB_VERSION = 2; // было 1 — добавлено хранилище категорий
let db;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('transactions')) {
        const s = d.createObjectStore('transactions', { keyPath: 'id' });
        s.createIndex('date', 'date');
        s.createIndex('kind', 'kind');
      }
      if (!d.objectStoreNames.contains('categories')) {
        d.createObjectStore('categories', { keyPath: 'name' });
      }
    };
    req.onsuccess = () => { db = req.result; resolve(db); };
    req.onerror = () => reject(req.error);
  });
}

/* ---------- транзакции ---------- */
function txStore(mode = 'readonly') {
  return db.transaction('transactions', mode).objectStore('transactions');
}

function addTx(tx) {
  return new Promise((resolve, reject) => {
    const req = txStore('readwrite').put(tx);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function deleteTx(id) {
  return new Promise((resolve, reject) => {
    const req = txStore('readwrite').delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function allTx() {
  return new Promise((resolve, reject) => {
    const req = txStore().getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function clearAllTx() {
  return new Promise((resolve, reject) => {
    const req = txStore('readwrite').clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/* ---------- категории ---------- */
function catStore(mode = 'readonly') {
  return db.transaction('categories', mode).objectStore('categories');
}

function getAllCategories() {
  return new Promise((resolve, reject) => {
    const req = catStore().getAll();
    req.onsuccess = () => resolve(req.result.map(c => c.name));
    req.onerror = () => reject(req.error);
  });
}

function addCategory(name) {
  return new Promise((resolve, reject) => {
    const req = catStore('readwrite').put({ name });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function deleteCategory(name) {
  return new Promise((resolve, reject) => {
    const req = catStore('readwrite').delete(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function seedCategoriesIfEmpty() {
  const list = await getAllCategories();
  if (list.length) return;
  const defaults = [
    'Офис', 'Московская', 'Российская', 'Пущино', 'Бригадная',
    'Стоматологии', 'Бензин', 'Ларгус', 'Захаров',
    'Покупка картриджей', 'Заправка картриджей', 'Инструмент'
  ];
  for (const n of defaults) await addCategory(n);
}

/** Переименовать категорию: создаёт новую, обновляет все транзакции, удаляет старую */
async function renameCategory(oldName, newName) {
  if (oldName === newName) return;
  const existing = await getAllCategories();
  if (existing.includes(newName)) throw new Error('Категория с таким именем уже существует');

  // обновляем транзакции
  const txs = await allTx();
  for (const t of txs.filter(t => t.category === oldName)) {
    t.category = newName;
    await addTx(t);
  }
  // создаём новую и удаляем старую
  await addCategory(newName);
  await deleteCategory(oldName);
}

/** Удалить категорию: все операции с ней переключаются на «Офис» */
async function deleteCategorySafe(name) {
  const txs = await allTx();
  for (const t of txs.filter(t => t.category === name)) {
    t.category = 'Офис';
    await addTx(t);
  }
  await deleteCategory(name);
}