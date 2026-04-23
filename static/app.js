// ── State ──────────────────────────────────────────────────────────────────
const state = {
  expenses: [],
  summary: null,
  budgets: [],
  month: new Date().toISOString().slice(0, 7),
};

const CAT_ICONS = {
  Food: '🍔', Transport: '🚗', Shopping: '🛍️',
  Entertainment: '🎬', Health: '💊', Education: '📚',
  Utilities: '⚡', Travel: '✈️', Other: '📦'
};
const CAT_COLORS = ['#c8f060','#7b6cff','#ff6c8a','#60c8f0','#f0c860','#a060f0','#60f0a0','#f06060','#f0a060'];

let trendChart, donutChart, barChart, polarChart;

// ── Init ───────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Set month picker
  document.getElementById('monthPicker').value = state.month;
  document.getElementById('fDate').value = new Date().toISOString().slice(0, 10);

  // Navigation
  document.querySelectorAll('.nav-item, .link-all').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      switchView(el.dataset.view);
      document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
      document.querySelector(`.nav-item[data-view="${el.dataset.view}"]`)?.classList.add('active');
    });
  });

  // Month picker
  document.getElementById('monthPicker').addEventListener('change', e => {
    state.month = e.target.value;
    loadAll();
  });

  // Modal
  document.getElementById('openAddModal').addEventListener('click', () => openModal());
  document.getElementById('openAddModal2').addEventListener('click', () => openModal());
  document.getElementById('closeModal').addEventListener('click', closeModal);
  document.getElementById('cancelModal').addEventListener('click', closeModal);
  document.getElementById('modalOverlay').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });

  // Form submit
  document.getElementById('expenseForm').addEventListener('submit', saveExpense);

  // Filters
  document.getElementById('catFilter').addEventListener('change', renderExpenseList);
  document.getElementById('searchBox').addEventListener('input', renderExpenseList);

  // Budget
  document.getElementById('saveBudget').addEventListener('click', saveBudget);

  loadAll();
});

// ── Load ───────────────────────────────────────────────────────────────────
async function loadAll() {
  await Promise.all([loadExpenses(), loadSummary(), loadBudgets()]);
  renderDashboard();
  renderExpenseList();
  renderAnalytics();
  renderBudgetGrid();
}

async function loadExpenses() {
  const res = await fetch(`/api/expenses?month=${state.month}`);
  state.expenses = await res.json();
}

async function loadSummary() {
  const res = await fetch(`/api/summary?month=${state.month}`);
  state.summary = await res.json();
}

async function loadBudgets() {
  const res = await fetch('/api/budgets');
  state.budgets = await res.json();
}

// ── Views ──────────────────────────────────────────────────────────────────
function switchView(view) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(`view-${view}`)?.classList.add('active');
}

// ── Dashboard ──────────────────────────────────────────────────────────────
function renderDashboard() {
  const s = state.summary;
  const [y, m] = state.month.split('-');
  const monthName = new Date(y, m - 1).toLocaleString('default', { month: 'long', year: 'numeric' });
  document.getElementById('dashPeriodLabel').textContent = monthName;

  // Stats
  document.getElementById('statTotal').textContent = fmt(s.total);
  document.getElementById('statCount').textContent = state.expenses.length;

  const delta = s.prev_total ? ((s.total - s.prev_total) / s.prev_total * 100).toFixed(1) : null;
  const deltaEl = document.getElementById('statDelta');
  deltaEl.textContent = delta ? `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)}% vs last month` : 'vs last month';
  deltaEl.style.color = delta > 0 ? '#ff6c8a' : delta < 0 ? '#c8f060' : '';

  if (s.by_category.length) {
    document.getElementById('statTopCat').textContent = `${CAT_ICONS[s.by_category[0].category] || '📦'} ${s.by_category[0].category}`;
    document.getElementById('statTopCatAmt').textContent = fmt(s.by_category[0].total);
  }

  const days = new Set(state.expenses.map(e => e.date)).size || 1;
  document.getElementById('statAvg').textContent = fmt(s.total / days);

  // Charts
  renderTrendChart();
  renderDonutChart();

  // Recent (last 5)
  const list = document.getElementById('recentList');
  const recent = state.expenses.slice(0, 5);
  list.innerHTML = recent.length ? recent.map(expenseHTML).join('') : emptyState('No expenses yet');
  attachExpenseActions(list);
}

// ── Expense List ───────────────────────────────────────────────────────────
function renderExpenseList() {
  const cat = document.getElementById('catFilter').value;
  const search = document.getElementById('searchBox').value.toLowerCase();

  // Populate category filter
  const cats = [...new Set(state.expenses.map(e => e.category))];
  const sel = document.getElementById('catFilter');
  const currentVal = sel.value;
  sel.innerHTML = '<option value="all">All Categories</option>' +
    cats.map(c => `<option value="${c}" ${currentVal === c ? 'selected' : ''}>${CAT_ICONS[c] || '📦'} ${c}</option>`).join('');

  let filtered = state.expenses;
  if (cat !== 'all') filtered = filtered.filter(e => e.category === cat);
  if (search) filtered = filtered.filter(e =>
    e.title.toLowerCase().includes(search) ||
    e.category.toLowerCase().includes(search) ||
    (e.note || '').toLowerCase().includes(search)
  );

  const list = document.getElementById('expenseList');
  list.innerHTML = filtered.length ? filtered.map(expenseHTML).join('') : emptyState('No matching expenses');
  attachExpenseActions(list);
}

function expenseHTML(e) {
  return `<div class="expense-item" data-id="${e.id}">
    <div class="expense-cat-icon">${CAT_ICONS[e.category] || '📦'}</div>
    <div class="expense-info">
      <div class="expense-title">${e.title}</div>
      <div class="expense-meta">${e.category} · ${formatDate(e.date)}${e.note ? ' · ' + e.note : ''}</div>
    </div>
    <div class="expense-amount">−${fmt(e.amount)}</div>
    <div class="expense-actions">
      <button class="btn-icon edit" title="Edit">✎</button>
      <button class="btn-icon del" title="Delete">✕</button>
    </div>
  </div>`;
}

function attachExpenseActions(container) {
  container.querySelectorAll('.btn-icon.del').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.closest('.expense-item').dataset.id;
      if (!confirm('Delete this expense?')) return;
      await fetch(`/api/expenses/${id}`, { method: 'DELETE' });
      await loadAll();
    });
  });
  container.querySelectorAll('.btn-icon.edit').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.closest('.expense-item').dataset.id;
      const exp = state.expenses.find(e => e.id == id);
      if (exp) openModal(exp);
    });
  });
}

function emptyState(msg) {
  return `<div class="empty-state"><div class="empty-icon">◌</div><div>${msg}</div></div>`;
}

// ── Modal ──────────────────────────────────────────────────────────────────
function openModal(exp = null) {
  document.getElementById('modalTitle').textContent = exp ? 'Edit Expense' : 'Add Expense';
  document.getElementById('editId').value = exp ? exp.id : '';
  document.getElementById('fTitle').value = exp ? exp.title : '';
  document.getElementById('fAmount').value = exp ? exp.amount : '';
  document.getElementById('fCategory').value = exp ? exp.category : '';
  document.getElementById('fDate').value = exp ? exp.date : new Date().toISOString().slice(0, 10);
  document.getElementById('fNote').value = exp ? (exp.note || '') : '';
  document.getElementById('modalOverlay').classList.add('open');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  document.getElementById('expenseForm').reset();
}

async function saveExpense(e) {
  e.preventDefault();
  const id = document.getElementById('editId').value;
  const payload = {
    title: document.getElementById('fTitle').value,
    amount: document.getElementById('fAmount').value,
    category: document.getElementById('fCategory').value,
    date: document.getElementById('fDate').value,
    note: document.getElementById('fNote').value,
  };
  if (id) {
    await fetch(`/api/expenses/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  } else {
    await fetch('/api/expenses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  }
  closeModal();
  await loadAll();
}

// ── Analytics ──────────────────────────────────────────────────────────────
function renderAnalytics() {
  renderBarChart();
  renderPolarChart();
  renderInsights();
}

function renderInsights() {
  const s = state.summary;
  const insights = [];

  if (s.by_category.length) {
    const top = s.by_category[0];
    insights.push({ tag: 'Top Spending', text: `${CAT_ICONS[top.category]} ${top.category} accounts for ${pct(top.total, s.total)}% of your spending (${fmt(top.total)}).` });
  }
  if (s.prev_total && s.total) {
    const diff = s.total - s.prev_total;
    insights.push({ tag: diff > 0 ? 'Spending Up' : 'Spending Down', text: `You spent ${fmt(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than last month (${fmt(s.prev_total)}).` });
  }
  if (state.expenses.length) {
    const maxSingle = state.expenses.reduce((a, b) => a.amount > b.amount ? a : b);
    insights.push({ tag: 'Biggest Expense', text: `Your biggest single expense was "${maxSingle.title}" at ${fmt(maxSingle.amount)}.` });
    const days = new Set(state.expenses.map(e => e.date)).size || 1;
    insights.push({ tag: 'Daily Average', text: `You average ${fmt(s.total / days)} per active day this month.` });
  }

  const list = document.getElementById('insightsList');
  list.innerHTML = insights.map(i => `
    <div class="insight-item">
      <div class="insight-tag">${i.tag}</div>
      <div>${i.text}</div>
    </div>
  `).join('') || '<div style="color:var(--text3);font-size:13px;">Add expenses to see insights.</div>';
}

// ── Budget ─────────────────────────────────────────────────────────────────
function renderBudgetGrid() {
  const cats = Object.keys(CAT_ICONS);
  const sel = document.getElementById('budgetCat');
  const bSel = document.getElementById('budgetCat');
  bSel.innerHTML = '<option value="">Select Category</option>' +
    cats.map(c => `<option value="${c}">${CAT_ICONS[c]} ${c}</option>`).join('');

  const grid = document.getElementById('budgetGrid');
  if (!state.budgets.length) {
    grid.innerHTML = '<div style="color:var(--text3);font-size:13px;padding:20px 0">No budgets set yet. Add one above.</div>';
    return;
  }

  grid.innerHTML = state.budgets.map(b => {
    const spent = (state.summary.by_category.find(c => c.category === b.category) || { total: 0 }).total;
    const p = Math.min((spent / b.monthly_limit) * 100, 100);
    const color = p >= 100 ? '#ff6c8a' : p >= 80 ? '#f0c860' : '#c8f060';
    return `<div class="budget-card">
      <div class="budget-card-header">
        <div class="budget-cat-name">${CAT_ICONS[b.category] || '📦'} ${b.category}</div>
        <div class="budget-pct">${p.toFixed(0)}%</div>
      </div>
      <div class="budget-bar-bg">
        <div class="budget-bar-fill" style="width:${p}%;background:${color}"></div>
      </div>
      <div class="budget-amounts">
        <div class="budget-spent">${fmt(spent)} spent</div>
        <div>of ${fmt(b.monthly_limit)}</div>
      </div>
    </div>`;
  }).join('');
}

async function saveBudget() {
  const cat = document.getElementById('budgetCat').value;
  const limit = document.getElementById('budgetLimit').value;
  if (!cat || !limit) { alert('Please select a category and enter a limit.'); return; }
  await fetch('/api/budgets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category: cat, limit }) });
  document.getElementById('budgetLimit').value = '';
  await loadBudgets();
  renderBudgetGrid();
}

// ── Charts ─────────────────────────────────────────────────────────────────
Chart.defaults.color = '#8888a8';
Chart.defaults.font.family = "'DM Mono', monospace";
Chart.defaults.borderColor = '#2a2a3a';

function renderTrendChart() {
  const data = state.summary.daily_trend;
  const labels = data.map(d => formatDate(d.date));
  const values = data.map(d => d.total);

  if (trendChart) trendChart.destroy();
  const ctx = document.getElementById('trendChart').getContext('2d');
  trendChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: values,
        borderColor: '#c8f060',
        backgroundColor: 'rgba(200,240,96,0.08)',
        borderWidth: 2,
        pointBackgroundColor: '#c8f060',
        pointRadius: 4,
        tension: 0.4,
        fill: true,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: '#1a1a24' } },
        y: { grid: { color: '#1a1a24' }, ticks: { callback: v => '₹' + (v >= 1000 ? (v/1000).toFixed(1)+'k' : v) } }
      }
    }
  });
}

function renderDonutChart() {
  const cats = state.summary.by_category.slice(0, 6);
  if (donutChart) donutChart.destroy();
  const ctx = document.getElementById('donutChart').getContext('2d');
  donutChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: cats.map(c => c.category),
      datasets: [{ data: cats.map(c => c.total), backgroundColor: CAT_COLORS, borderWidth: 0, hoverOffset: 6 }]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { position: 'bottom', labels: { padding: 12, boxWidth: 10, font: { size: 11 } } } },
      cutout: '65%'
    }
  });
}

function renderBarChart() {
  const cats = state.summary.by_category;
  if (barChart) barChart.destroy();
  const ctx = document.getElementById('barChart').getContext('2d');
  barChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: cats.map(c => `${CAT_ICONS[c.category] || '📦'} ${c.category}`),
      datasets: [{
        data: cats.map(c => c.total),
        backgroundColor: CAT_COLORS,
        borderRadius: 8,
        borderSkipped: false,
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: '#1a1a24' }, ticks: { callback: v => '₹' + (v >= 1000 ? (v/1000).toFixed(1)+'k' : v) } },
        y: { grid: { display: false } }
      }
    }
  });
}

function renderPolarChart() {
  const cats = state.summary.by_category;
  if (polarChart) polarChart.destroy();
  const ctx = document.getElementById('polarChart').getContext('2d');
  polarChart = new Chart(ctx, {
    type: 'polarArea',
    data: {
      labels: cats.map(c => c.category),
      datasets: [{ data: cats.map(c => c.total), backgroundColor: CAT_COLORS.map(c => c + 'bb'), borderColor: CAT_COLORS, borderWidth: 1 }]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { position: 'right', labels: { padding: 14, boxWidth: 10, font: { size: 11 } } } },
    }
  });
}

// ── Helpers ────────────────────────────────────────────────────────────────
function fmt(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}
function pct(a, b) { return b ? ((a / b) * 100).toFixed(1) : 0; }
function formatDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
