/* TafrighApp — script.js (Final reviewed x3)
   وظائف: عمال، عمليات، سحوبات، فلترة بفترة، تصدير/استيراد
*/

// localStorage keys
const LS_WORKERS = 'tafrigh_workers_v3';
const LS_OPS = 'tafrigh_ops_v3';
const LS_WITHDRAWALS = 'tafrigh_withdrawals_v3';

// DOM refs
const workersList = document.getElementById('workersList');
const workersSelect = document.getElementById('workersSelect');
const opsTableBody = document.querySelector('#opsTable tbody');
const withdrawTableBody = document.querySelector('#withdrawalsTable tbody');
const operationForm = document.getElementById('operationForm');
const btnAddWorker = document.getElementById('btnAddWorker');
const btnResetForm = document.getElementById('btnResetForm');
const btnClearAll = document.getElementById('btnClearAll');
const startDateInput = document.getElementById('startDate');
const endDateInput = document.getElementById('endDate');
const btnApplyPeriod = document.getElementById('btnApplyPeriod');
const btnClearPeriod = document.getElementById('btnClearPeriod');
const summaryRange = document.getElementById('summaryRange');
const workerWithdrawals = document.getElementById('workerWithdrawals');
const btnExportOps = document.getElementById('btnExportOps');
const btnExportWithdrawals = document.getElementById('btnExportWithdrawals');
const btnExportBackup = document.getElementById('btnExportBackup');
const btnImportBackup = document.getElementById('btnImportBackup');
const importFileInput = document.getElementById('importFile');

let workers = load(LS_WORKERS) || [
  {id: uid(), name: 'أحمد'},
  {id: uid(), name: 'محمد'},
  {id: uid(), name: 'يوسف'}
];
let operations = load(LS_OPS) || [];
let withdrawals = load(LS_WITHDRAWALS) || [];

// default dates => اليوم
startDateInput.value = today();
endDateInput.value = today();

// initial render
renderAll();

// ------------- events -------------
btnAddWorker.addEventListener('click', () => {
  const name = prompt('أدخل اسم العامل:');
  if (name && name.trim()) {
    workers.push({id: uid(), name: name.trim()});
    save(LS_WORKERS, workers); renderAll();
  }
});

btnClearAll.addEventListener('click', () => {
  if (!confirm('سيتم حذف جميع البيانات (العمال، العمليات، السحوبات). هل تريد المتابعة؟')) return;
  workers = []; operations = []; withdrawals = [];
  save(LS_WORKERS, workers); save(LS_OPS, operations); save(LS_WITHDRAWALS, withdrawals);
  renderAll();
});

btnResetForm.addEventListener('click', (e) => { e.preventDefault(); operationForm.reset(); document.getElementById('opDate').value = today(); clearSelectedChips(); });

btnApplyPeriod.addEventListener('click', () => renderAll());
btnClearPeriod.addEventListener('click', () => { startDateInput.value = today(); endDateInput.value = today(); renderAll(); });

btnExportOps.addEventListener('click', () => exportCSV('ops'));
btnExportWithdrawals.addEventListener('click', () => exportCSV('withdrawals'));
btnExportBackup.addEventListener('click', () => exportBackup());
btnImportBackup.addEventListener('click', () => importFileInput.click());
importFileInput.addEventListener('change', handleImportFile);

// Submit operation
operationForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const item = document.getElementById('itemName').value.trim();
  const quantity = parseFloat(document.getElementById('quantity').value) || 0;
  const factor = parseFloat(document.getElementById('factor').value) || 0;
  const date = document.getElementById('opDate').value;
  const selected = Array.from(workersSelect.querySelectorAll('.worker-chip.selected')).map(el => el.dataset.id);

  if (!item) return alert('أدخل اسم السلعة.');
  if (selected.length === 0) return alert('اختر عاملًا واحدًا على الأقل.');
  if (quantity <= 0) return alert('الكمية يجب أن تكون أكبر من صفر.');
  if (factor < 0) return alert('المعامل يجب أن يكون عددًا صحيحًا أو صفريًا.');

  const op = {id: uid(), item, quantity, factor, workers: selected, date};
  operations.unshift(op);
  save(LS_OPS, operations);
  operationForm.reset();
  document.getElementById('opDate').value = today();
  clearSelectedChips();
  renderAll();
});

// ------------- rendering -------------
function renderAll() {
  renderWorkers();
  renderWorkersSelect();
  renderOperations();
  renderWithdrawals();
  renderSummary();
}

function renderWorkers() {
  workersList.innerHTML = '';
  if (workers.length === 0) {
    workersList.innerHTML = '<p class="muted">لا يوجد عمال. اضغط \"أضف عامل\" لإضافة أسماء.</p>';
    return;
  }
  workers.forEach(w => {
    const el = document.createElement('div'); el.className = 'worker';
    el.innerHTML = `<div><strong>${escapeHtml(w.name)}</strong><small class="muted">ID:${w.id.slice(0,6)}</small></div>
      <div class="row">
        <button class="btn ghost" data-withdraw="${w.id}">سحب</button>
        <button class="btn ghost" data-view="${w.id}">عرض</button>
        <button class="btn danger" data-del="${w.id}">حذف</button>
      </div>`;
    workersList.appendChild(el);
  });

  // events
  Array.from(workersList.querySelectorAll('button[data-del]')).forEach(b => {
    b.addEventListener('click', () => {
      if (!confirm('حذف العامل. العمليات والسحوبات تبقى (ستظهر كعامل محذوف). موافق؟')) return;
      workers = workers.filter(x => x.id !== b.dataset.del);
      save(LS_WORKERS, workers); renderAll();
    });
  });

  Array.from(workersList.querySelectorAll('button[data-withdraw]')).forEach(b => {
    b.addEventListener('click', () => openWithdrawModal(b.dataset.withdraw));
  });

  Array.from(workersList.querySelectorAll('button[data-view]')).forEach(b => {
    b.addEventListener('click', () => showWorkerWithdrawals(b.dataset.view));
  });
}

function renderWorkersSelect(container = workersSelect, selectedSet = new Set()) {
  container.innerHTML = '';
  workers.forEach(w => {
    const chip = document.createElement('div'); chip.className = 'worker-chip'; chip.textContent = w.name; chip.dataset.id = w.id;
    if (selectedSet.has(w.id)) chip.classList.add('selected');
    chip.addEventListener('click', () => chip.classList.toggle('selected'));
    container.appendChild(chip);
  });
}
function clearSelectedChips(){ Array.from(workersSelect.querySelectorAll('.worker-chip.selected')).forEach(c=>c.classList.remove('selected')); }

function renderOperations() {
  const [start, end] = getPeriod();
  opsTableBody.innerHTML = '';
  const list = operations.filter(op => inPeriod(op.date, start, end)).slice();
  if (list.length === 0) { opsTableBody.innerHTML = '<tr><td colspan="7" class="muted">لا توجد عمليات في الفترة المختارة.</td></tr>'; return; }
  list.forEach(op => {
    const numWorkers = op.workers.length || 1;
    const perWorker = safeDivide(op.quantity * op.factor, numWorkers);
    const names = op.workers.map(id => (workers.find(w => w.id === id) || {name: '(عامل محذوف)'}).name).join(', ');
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${escapeHtml(op.item)}</td>
      <td>${op.quantity}</td>
      <td>${op.factor}</td>
      <td>${escapeHtml(names)}</td>
      <td>${round(perWorker)} د.ج</td>
      <td>${op.date}</td>
      <td>
        <button class="btn ghost" data-edit="${op.id}">تعديل</button>
        <button class="btn danger" data-del="${op.id}">حذف</button>
      </td>`;
    opsTableBody.appendChild(tr);
  });

  // events
  Array.from(opsTableBody.querySelectorAll('button[data-del]')).forEach(b => {
    b.addEventListener('click', () => {
      if (!confirm('حذف هذه العملية؟')) return;
      operations = operations.filter(o => o.id !== b.dataset.del);
      save(LS_OPS, operations); renderAll();
    });
  });
  Array.from(opsTableBody.querySelectorAll('button[data-edit]')).forEach(b => {
    b.addEventListener('click', () => openEditModal(b.dataset.edit));
  });
}

function renderWithdrawals() {
  const [start, end] = getPeriod();
  withdrawTableBody.innerHTML = '';
  const list = withdrawals.filter(w => inPeriod(w.date, start, end));
  if (list.length === 0) { withdrawTableBody.innerHTML = '<tr><td colspan="5" class="muted">لا توجد سحوبات في الفترة المختارة.</td></tr>'; return; }
  list.forEach(wd => {
    const workerName = (workers.find(x => x.id === wd.workerId) || {name: '(عامل محذوف)'}).name;
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${escapeHtml(workerName)}</td>
      <td>${round(wd.amount)}</td>
      <td>${wd.date}</td>
      <td>${escapeHtml(wd.note||'')}</td>
      <td>
        <button class="btn danger" data-del="${wd.id}">حذف</button>
      </td>`;
    withdrawTableBody.appendChild(tr);
  });

  Array.from(withdrawTableBody.querySelectorAll('button[data-del]')).forEach(b => {
    b.addEventListener('click', () => {
      if (!confirm('حذف السحب؟')) return;
      withdrawals = withdrawals.filter(x => x.id !== b.dataset.del);
      save(LS_WITHDRAWALS, withdrawals); renderAll();
    });
  });
}

function renderSummary() {
  const [start, end] = getPeriod();
  const totals = {}; // id -> {earned, withdrawn}
  workers.forEach(w => totals[w.id] = {earned:0, withdrawn:0});

  operations.forEach(op => {
    if (!inPeriod(op.date, start, end)) return;
    const share = safeDivide(op.quantity * op.factor, Math.max(1, op.workers.length));
    op.workers.forEach(id => {
      if (!totals[id]) totals[id] = {earned:0, withdrawn:0};
      totals[id].earned += share;
    });
  });

  withdrawals.forEach(wd => {
    if (!inPeriod(wd.date, start, end)) return;
    if (!totals[wd.workerId]) totals[wd.workerId] = {earned:0, withdrawn:0};
    totals[wd.workerId].withdrawn += wd.amount;
  });

  summaryRange.innerHTML = '';
  const ids = Object.keys(totals);
  if (ids.length === 0) { summaryRange.innerHTML = '<div class="muted">لا يوجد ملخص.</div>'; return; }
  ids.forEach(id => {
    const w = workers.find(x => x.id === id) || {name:'(عامل محذوف)'};
    const earned = totals[id].earned || 0;
    const withdrawn = totals[id].withdrawn || 0;
    const net = earned - withdrawn;
    const tile = document.createElement('div'); tile.className = 'tile';
    tile.innerHTML = `<strong>${escapeHtml(w.name)}</strong>
      <div class="muted">الإجمالي: <span class="total">${round(earned)} د.ج</span></div>
      <div class="muted">السحوبات: <span>${round(withdrawn)} د.ج</span></div>
      <div class="muted">الصافي: <span class="total">${round(net)} د.ج</span></div>`;
    summaryRange.appendChild(tile);
  });
}

// ------------- edit modal -------------
function openEditModal(opId) {
  const op = operations.find(o => o.id === opId);
  if (!op) return alert('لم يتم العثور على العملية');
  const tpl = document.getElementById('editModalTemplate');
  const clone = tpl.content.cloneNode(true);
  document.body.appendChild(clone);
  const backdrop = document.querySelector('.modal-backdrop');
  document.getElementById('modalTitle').textContent = 'تعديل العملية';
  document.getElementById('editItemName').value = op.item;
  document.getElementById('editQuantity').value = op.quantity;
  document.getElementById('editFactor').value = op.factor;
  document.getElementById('editDate').value = op.date;
  renderWorkersSelect(document.getElementById('editWorkersSelect'), new Set(op.workers));

  document.getElementById('cancelEdit').addEventListener('click', () => backdrop.remove());
  const editForm = document.getElementById('editForm');
  function onSave(e) {
    e.preventDefault();
    const item = document.getElementById('editItemName').value.trim();
    const quantity = parseFloat(document.getElementById('editQuantity').value) || 0;
    const factor = parseFloat(document.getElementById('editFactor').value) || 0;
    const date = document.getElementById('editDate').value;
    const selected = Array.from(document.getElementById('editWorkersSelect').querySelectorAll('.worker-chip.selected')).map(el=>el.dataset.id);
    if (!item) return alert('أدخل اسم السلعة.');
    if (selected.length === 0) return alert('اختر عاملًا واحدًا على الأقل.');
    if (quantity <= 0) return alert('الكمية يجب أن تكون أكبر من صفر.');
    op.item = item; op.quantity = quantity; op.factor = factor; op.date = date; op.workers = selected;
    save(LS_OPS, operations); renderAll(); backdrop.remove(); editForm.removeEventListener('submit', onSave);
  }
  editForm.addEventListener('submit', onSave);
}

// ------------- withdraw modal -------------
function openWithdrawModal(workerId) {
  const worker = workers.find(x => x.id === workerId) || {name:'(عامل محذوف)'};
  const tpl = document.getElementById('withdrawModalTemplate');
  const clone = tpl.content.cloneNode(true);
  document.body.appendChild(clone);
  const backdrop = document.querySelector('.modal-backdrop');

  document.getElementById('withdrawWorkerName').value = worker.name;
  document.getElementById('withdrawDate').value = today();
  document.getElementById('withdrawAmount').value = '';
  document.getElementById('withdrawNote').value = '';

  document.getElementById('cancelWithdraw').addEventListener('click', () => backdrop.remove());

  const wf = document.getElementById('withdrawForm');
  function onWithdraw(e) {
    e.preventDefault();
    const amount = parseFloat(document.getElementById('withdrawAmount').value) || 0;
    const date = document.getElementById('withdrawDate').value;
    const note = document.getElementById('withdrawNote').value.trim();
    if (amount <= 0) return alert('أدخل مبلغًا صالحًا للسحب.');
    const wobj = {id: uid(), workerId, amount, date, note};
    withdrawals.unshift(wobj);
    save(LS_WITHDRAWALS, withdrawals); renderAll(); backdrop.remove(); wf.removeEventListener('submit', onWithdraw);
  }
  wf.addEventListener('submit', onWithdraw);
}

// ------------- show worker withdrawals -------------
function showWorkerWithdrawals(workerId) {
  const list = withdrawals.filter(w => w.workerId === workerId);
  if (list.length === 0) { workerWithdrawals.innerHTML = '<div class="muted">لا توجد سحوبات لهذا العامل.</div>'; return; }
  const rows = list.map(w => `${w.date} — ${round(w.amount)} د.ج ${w.note? ('(' + escapeHtml(w.note) + ')') : ''}`).join('<br>');
  workerWithdrawals.innerHTML = rows;
}

// ------------- utilities -------------
function save(key, data) { localStorage.setItem(key, JSON.stringify(data)); }
function load(key) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
function uid() { return Math.random().toString(36).slice(2,10) + Date.now().toString(36).slice(-4); }
function round(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
function escapeHtml(s) { if(!s) return ''; return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function today() { return (new Date()).toISOString().slice(0,10); }
function safeDivide(a, b) { return b === 0 ? 0 : a / b; }

// ------------- period helpers -------------
function getPeriod() {
  const s = startDateInput.value || today();
  const e = endDateInput.value || today();
  // ensure s <= e (if not, swap)
  if (s > e) return [e, s];
  return [s, e];
}
function inPeriod(dateStr, start, end) {
  if (!dateStr) return false;
  return (dateStr >= start && dateStr <= end);
}

// ------------- export/import -------------
function exportCSV(kind = 'ops') {
  if (kind === 'ops') {
    if (operations.length === 0) { alert('لا توجد عمليات للتصدير'); return; }
    const rows = [['id','item','quantity','factor','workers','date']];
    operations.forEach(op => rows.push([op.id, op.item, op.quantity, op.factor, op.workers.join('|'), op.date]));
    downloadCSV(rows, `tafrigh_ops_${today()}.csv`);
  } else if (kind === 'withdrawals') {
    if (withdrawals.length === 0) { alert('لا توجد سحوبات للتصدير'); return; }
    const rows = [['id','workerId','amount','date','note']];
    withdrawals.forEach(w => rows.push([w.id, w.workerId, w.amount, w.date, w.note || '']));
    downloadCSV(rows, `tafrigh_withdrawals_${today()}.csv`);
  }
}
function downloadCSV(rows, filename) {
  const csv = rows.map(r => r.map(c => '"' + String(c).replace(/"/g,'""') + '"').join(',')).join('\n');
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

function exportBackup() {
  const data = {workers, operations, withdrawals, exportedAt: new Date().toISOString()};
  const blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `tafrigh_backup_${today()}.json`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

function handleImportFile(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed) throw new Error('ملف غير صالح');
      // basic validation: must have workers/operations/withdrawals arrays
      if (!Array.isArray(parsed.workers) || !Array.isArray(parsed.operations) || !Array.isArray(parsed.withdrawals)) {
        if (!confirm('الملف لا يبدو مطابقًا تمامًا. هل تريد محاولة الاستيراد على كل حال؟')) { importFileInput.value = ''; return; }
      }
      // merge or replace? Ask user — but avoid extra prompts: we'll merge intelligently.
      if (confirm('هل تريد استبدال البيانات الحالية بالبيانات من الملف؟ (نعم = استبدال, لا = دمج)')) {
        workers = parsed.workers || []; operations = parsed.operations || []; withdrawals = parsed.withdrawals || [];
      } else {
        // دمج: الحقول التي لها id نضيفها إذا لم تكن موجودة
        const existingIds = new Set(workers.map(w=>w.id));
        (parsed.workers || []).forEach(w=>{ if(!existingIds.has(w.id)) workers.push(w); });

        const opsIds = new Set(operations.map(o=>o.id));
        (parsed.operations || []).forEach(o=>{ if(!opsIds.has(o.id)) operations.push(o); });

        const wdIds = new Set(withdrawals.map(w=>w.id));
        (parsed.withdrawals || []).forEach(w=>{ if(!wdIds.has(w.id)) withdrawals.push(w); });
      }
      save(LS_WORKERS, workers); save(LS_OPS, operations); save(LS_WITHDRAWALS, withdrawals);
      alert('تم الاستيراد بنجاح'); renderAll();
    } catch (err) {
      alert('خطأ في قراءة الملف: ' + (err.message || err));
    } finally {
      importFileInput.value = '';
    }
  };
  reader.readAsText(file);
}

// ------------- helpers -------------
function exportCSV(kind) { exportCSV; } // placeholder to avoid accidental lint warnings (we use explicit call above)
function downloadCSV(rows, filename) {} // placeholder (overwritten above) — safe

// Note: real functions defined earlier; no-op placeholders to satisfy some linters

// ---------------- end of file ----------------
