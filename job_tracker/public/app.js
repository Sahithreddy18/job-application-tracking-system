const API = 'http://localhost:3000/api';

// ─── AUTH GUARD ───────────────────────────────────────────────────────────────
const token = localStorage.getItem('jt_token');
const currentUser = JSON.parse(localStorage.getItem('jt_user') || 'null');

if (!token || !currentUser) {
  window.location.href = '/auth.html';
}

function authHeaders() {
  return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };
}

async function logout() {
  try { await fetch(`${API}/auth/logout`, { method: 'POST', headers: authHeaders() }); } catch(e) {}
  localStorage.removeItem('jt_token');
  localStorage.removeItem('jt_user');
  window.location.href = '/auth.html';
}

// ─── NAVIGATION ──────────────────────────────────────────────────────────────
function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + page).classList.add('active');
  document.querySelector(`[data-page="${page}"]`).classList.add('active');
  document.getElementById('page-title').textContent =
    { dashboard: 'Dashboard', applications: 'Applications', reminders: 'Reminders', analytics: 'Analytics' }[page];

  if (page === 'dashboard') loadDashboard();
  if (page === 'applications') loadApplications();
  if (page === 'reminders') loadRemindersPage();
  if (page === 'analytics') loadAnalytics();

  // close sidebar on mobile
  if (window.innerWidth < 640) document.getElementById('sidebar').classList.remove('open');
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ─── TOAST ───────────────────────────────────────────────────────────────────
function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast ${type} show`;
  setTimeout(() => t.classList.remove('show'), 3000);
}

// ─── STATUS COLORS ────────────────────────────────────────────────────────────
const STATUS_COLORS = {
  Applied: 'var(--accent3)',
  Shortlisted: 'var(--yellow)',
  Interview: 'var(--accent2)',
  Offer: 'var(--green)',
  Rejected: 'var(--red)'
};

function badge(status) {
  return `<span class="badge badge-${status}">${status}</span>`;
}

// ─── DASHBOARD ────────────────────────────────────────────────────────────────
async function loadDashboard() {
  try {
    const [appsRes, analyticsRes, remRes] = await Promise.all([
      fetch(`${API}/applications`, { headers: authHeaders() }),
      fetch(`${API}/analytics`, { headers: authHeaders() }),
      fetch(`${API}/reminders`, { headers: authHeaders() })
    ]);
    const apps = await appsRes.json();
    const analytics = await analyticsRes.json();
    const reminders = await remRes.json();

    renderStatGrid(analytics.data);
    renderRecentList(apps.data.slice(0, 5));
    renderRemindersDash(reminders.data.slice(0, 4));
    renderStatusBars(analytics.data);
  } catch (e) {
    showToast('Could not connect to server. Is it running?', 'error');
  }
}

function renderStatGrid(data) {
  const stats = [
    { label: 'Total Applied', value: data.total, sub: 'All time', color: 'var(--accent)', },
    { label: 'In Progress', value: (data.statusCounts['Interview'] || 0) + (data.statusCounts['Shortlisted'] || 0), sub: 'Active pipelines', color: 'var(--accent2)' },
    { label: 'Offers Received', value: data.statusCounts['Offer'] || 0, sub: `${data.offerRate}% offer rate`, color: 'var(--green)' },
    { label: 'Response Rate', value: `${data.responseRate}%`, sub: 'Interview or above', color: 'var(--yellow)' }
  ];

  document.getElementById('stat-grid').innerHTML = stats.map(s => `
    <div class="stat-card" style="--stat-color:${s.color}">
      <div class="stat-label">${s.label}</div>
      <div class="stat-value" style="color:${s.color}">${s.value}</div>
      <div class="stat-sub">${s.sub}</div>
    </div>
  `).join('');
}

function renderRecentList(apps) {
  const el = document.getElementById('recent-list');
  if (!apps.length) { el.innerHTML = '<div class="empty-state"><div class="big">📋</div><p>No applications yet</p></div>'; return; }
  el.innerHTML = apps.map(a => `
    <div class="recent-item">
      <div class="ri-left">
        <div class="ri-company">${a.company}</div>
        <div class="ri-role">${a.role}</div>
      </div>
      <div class="ri-right">
        <span class="ri-date">${formatDate(a.appliedDate)}</span>
        ${badge(a.status)}
      </div>
    </div>
  `).join('');
}

function renderRemindersDash(reminders) {
  const el = document.getElementById('reminder-list-dash');
  if (!reminders.length) { el.innerHTML = '<div class="empty-state"><div class="big">🔔</div><p>No reminders set</p></div>'; return; }
  el.innerHTML = reminders.map(r => `
    <div class="reminder-item">
      <div class="rem-dot ${r.type}"></div>
      <div class="rem-info">
        <div class="rem-title">${r.title}</div>
        <div class="rem-meta">${r.type} · ${formatDate(r.date)} ${r.time ? '· ' + r.time : ''}</div>
      </div>
    </div>
  `).join('');
}

function renderStatusBars(data) {
  const statuses = ['Applied', 'Shortlisted', 'Interview', 'Offer', 'Rejected'];
  const max = Math.max(...statuses.map(s => data.statusCounts[s] || 0), 1);
  document.getElementById('status-bars').innerHTML = statuses.map(s => {
    const count = data.statusCounts[s] || 0;
    const pct = Math.round(count / max * 100);
    return `
      <div class="status-bar-row">
        <div class="sb-label">${s}</div>
        <div class="sb-bar-wrap">
          <div class="sb-bar" style="width:${pct}%;background:${STATUS_COLORS[s]}"></div>
        </div>
        <div class="sb-count" style="color:${STATUS_COLORS[s]}">${count}</div>
      </div>`;
  }).join('');
}

// ─── APPLICATIONS PAGE ────────────────────────────────────────────────────────
async function loadApplications() {
  const search = document.getElementById('search-input')?.value || '';
  const status = document.getElementById('filter-status')?.value || 'All';
  const source = document.getElementById('filter-source')?.value || 'All';

  try {
    const params = new URLSearchParams({ search, status, source });
    const res = await fetch(`${API}/applications?${params}`, { headers: authHeaders() });
    const data = await res.json();

    document.getElementById('app-count').textContent = `Showing ${data.total} application${data.total !== 1 ? 's' : ''}`;
    renderTable(data.data);
  } catch (e) {
    showToast('Could not load applications', 'error');
  }
}

function renderTable(apps) {
  const el = document.getElementById('applications-table');
  if (!apps.length) {
    el.innerHTML = '<div class="empty-state"><div class="big">🔍</div><p>No applications found</p></div>';
    return;
  }

  el.innerHTML = `
    <div class="table-wrap">
      <table class="app-table">
        <thead>
          <tr>
            <th>Company</th>
            <th>Role</th>
            <th>Location</th>
            <th>Source</th>
            <th>Status</th>
            <th>Applied</th>
            <th>Salary</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${apps.map(a => `
            <tr>
              <td class="td-company">${a.company}</td>
              <td class="td-role">${a.role}</td>
              <td style="color:var(--text2);font-size:13px">${a.location || '—'}</td>
              <td style="font-size:13px;color:var(--text2)">${a.source}</td>
              <td>${badge(a.status)}</td>
              <td class="td-date">${formatDate(a.appliedDate)}</td>
              <td class="td-salary">${a.salary ? '₹' + Number(a.salary).toLocaleString() : '—'}</td>
              <td>
                <button class="btn-icon" onclick="openEditModal('${a.id}')" title="Edit">✏️</button>
                <button class="btn-icon del" onclick="deleteApp('${a.id}')" title="Delete">🗑️</button>
                ${a.link ? `<a href="${a.link}" target="_blank" class="btn-icon" title="Open link">🔗</a>` : ''}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
}

// ─── ADD / EDIT MODAL ─────────────────────────────────────────────────────────
function openAddModal() {
  document.getElementById('modal-title').textContent = 'Add Application';
  document.getElementById('edit-id').value = '';
  clearForm();
  document.getElementById('f-applied').value = new Date().toISOString().split('T')[0];
  document.getElementById('modal-overlay').classList.add('open');
}

async function openEditModal(id) {
  try {
    const res = await fetch(`${API}/applications/${id}`, { headers: authHeaders() });
    const data = await res.json();
    const a = data.data;

    document.getElementById('modal-title').textContent = 'Edit Application';
    document.getElementById('edit-id').value = a.id;
    document.getElementById('f-company').value = a.company;
    document.getElementById('f-role').value = a.role;
    document.getElementById('f-location').value = a.location || '';
    document.getElementById('f-source').value = a.source;
    document.getElementById('f-status').value = a.status;
    document.getElementById('f-salary').value = a.salary || '';
    document.getElementById('f-applied').value = a.appliedDate || '';
    document.getElementById('f-followup').value = a.followUpDate || '';
    document.getElementById('f-link').value = a.link || '';
    document.getElementById('f-notes').value = a.notes || '';
    document.getElementById('modal-overlay').classList.add('open');
  } catch (e) {
    showToast('Could not load application', 'error');
  }
}

function closeAddModal() {
  document.getElementById('modal-overlay').classList.remove('open');
}

function closeModal(e) {
  if (e.target === document.getElementById('modal-overlay')) closeAddModal();
}

function clearForm() {
  ['f-company','f-role','f-location','f-salary','f-applied','f-followup','f-link','f-notes'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('f-source').value = 'LinkedIn';
  document.getElementById('f-status').value = 'Applied';
}

async function saveApplication() {
  const id = document.getElementById('edit-id').value;
  const company = document.getElementById('f-company').value.trim();
  const role = document.getElementById('f-role').value.trim();

  if (!company || !role) { showToast('Company and Role are required!', 'error'); return; }

  const payload = {
    company, role,
    location: document.getElementById('f-location').value.trim(),
    source: document.getElementById('f-source').value,
    status: document.getElementById('f-status').value,
    salary: document.getElementById('f-salary').value,
    appliedDate: document.getElementById('f-applied').value,
    followUpDate: document.getElementById('f-followup').value,
    link: document.getElementById('f-link').value.trim(),
    notes: document.getElementById('f-notes').value.trim()
  };

  try {
    const url = id ? `${API}/applications/${id}` : `${API}/applications`;
    const method = id ? 'PUT' : 'POST';
    const res = await fetch(url, { method, headers: authHeaders(), body: JSON.stringify(payload) });
    const data = await res.json();

    if (data.success) {
      showToast(data.message, 'success');
      closeAddModal();
      loadApplications();
      loadDashboard();
    } else {
      showToast(data.message || 'Error saving', 'error');
    }
  } catch (e) {
    showToast('Server error', 'error');
  }
}

async function deleteApp(id) {
  if (!confirm('Delete this application?')) return;
  try {
    const res = await fetch(`${API}/applications/${id}`, { method: 'DELETE', headers: authHeaders() });
    const data = await res.json();
    if (data.success) { showToast('Deleted!', 'success'); loadApplications(); }
  } catch (e) {
    showToast('Error deleting', 'error');
  }
}

// ─── REMINDERS PAGE ───────────────────────────────────────────────────────────
async function loadRemindersPage() {
  try {
    const res = await fetch(`${API}/reminders`, { headers: authHeaders() });
    const data = await res.json();
    const el = document.getElementById('reminders-full-list');

    if (!data.data.length) {
      el.innerHTML = '<div class="empty-state"><div class="big">🔔</div><p>No reminders yet. Add one!</p></div>';
      return;
    }

    el.innerHTML = data.data.map(r => `
      <div class="reminder-item" id="rem-${r.id}">
        <div class="rem-dot ${r.type}"></div>
        <div class="rem-info">
          <div class="rem-title">${r.title}</div>
          <div class="rem-meta">${r.type} · ${formatDate(r.date)} ${r.time ? '· ' + r.time : ''}</div>
        </div>
        <div class="rem-actions">
          <button class="btn-icon" onclick="completeReminder('${r.id}')" title="Mark done">✅</button>
          <button class="btn-icon del" onclick="deleteReminder('${r.id}')" title="Delete">🗑️</button>
        </div>
      </div>
    `).join('');
  } catch (e) {
    showToast('Could not load reminders', 'error');
  }
}

async function addReminder() {
  const title = document.getElementById('rem-title').value.trim();
  const date = document.getElementById('rem-date').value;
  const time = document.getElementById('rem-time').value;
  const type = document.getElementById('rem-type').value;

  if (!title || !date) { showToast('Title and date are required!', 'error'); return; }

  try {
    const res = await fetch(`${API}/reminders`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title, date, time, type })
    });
    const data = await res.json();
    if (data.success) {
      showToast('Reminder set! 🔔', 'success');
      document.getElementById('rem-title').value = '';
      document.getElementById('rem-date').value = '';
      document.getElementById('rem-time').value = '';
      loadRemindersPage();
    }
  } catch (e) {
    showToast('Error adding reminder', 'error');
  }
}

async function completeReminder(id) {
  try {
    await fetch(`${API}/reminders/${id}/complete`, { method: 'PUT', headers: authHeaders() });
    showToast('Reminder completed! ✅', 'success');
    loadRemindersPage();
  } catch (e) { showToast('Error', 'error'); }
}

async function deleteReminder(id) {
  try {
    await fetch(`${API}/reminders/${id}`, { method: 'DELETE', headers: authHeaders() });
    showToast('Reminder deleted', 'info');
    loadRemindersPage();
  } catch (e) { showToast('Error', 'error'); }
}

// ─── ANALYTICS PAGE ───────────────────────────────────────────────────────────
async function loadAnalytics() {
  try {
    const res = await fetch(`${API}/analytics`, { headers: authHeaders() });
    const { data } = await res.json();

    // Top cards
    document.getElementById('analytics-grid').innerHTML = `
      <div class="analytics-card">
        <div class="ac-label">Total Applications</div>
        <div class="ac-value" style="color:var(--accent)">${data.total}</div>
        <div class="ac-sub">All time</div>
      </div>
      <div class="analytics-card">
        <div class="ac-label">Response Rate</div>
        <div class="ac-value" style="color:var(--yellow)">${data.responseRate}%</div>
        <div class="ac-sub">Shortlisted + Interview + Offer</div>
      </div>
      <div class="analytics-card">
        <div class="ac-label">Offer Rate</div>
        <div class="ac-value" style="color:var(--green)">${data.offerRate}%</div>
        <div class="ac-sub">${data.statusCounts['Offer'] || 0} offer(s) received</div>
      </div>
    `;

    // Source chart
    const sources = Object.entries(data.sourceCounts).sort((a, b) => b[1] - a[1]);
    const maxS = Math.max(...sources.map(s => s[1]), 1);
    document.getElementById('source-chart').innerHTML = sources.length
      ? sources.map(([src, count]) => `
          <div class="source-row">
            <div class="source-label">${src}</div>
            <div class="source-bar-wrap">
              <div class="source-bar" style="width:${Math.round(count / maxS * 100)}%"></div>
            </div>
            <div class="source-count">${count}</div>
          </div>`).join('')
      : '<div class="empty-state"><p>No data yet</p></div>';

    // Status donut (CSS-only visual)
    const statuses = Object.entries(data.statusCounts);
    const total = statuses.reduce((s, [, v]) => s + v, 0) || 1;
    document.getElementById('status-donut').innerHTML = `
      <div class="donut-wrap">
        <div class="donut-legend">
          ${statuses.map(([s, c]) => `
            <div class="donut-legend-item">
              <div class="donut-dot" style="background:${STATUS_COLORS[s] || 'var(--text3)'}"></div>
              <span style="color:var(--text2)">${s}</span>
              <span style="margin-left:auto;font-weight:600">${c} <span style="color:var(--text3);font-weight:400">(${Math.round(c/total*100)}%)</span></span>
            </div>`).join('')}
        </div>
      </div>`;

    // Monthly chart
    const months = Object.entries(data.monthlyData).sort();
    const maxM = Math.max(...months.map(m => m[1]), 1);
    document.getElementById('monthly-chart').innerHTML = months.length
      ? `<div class="monthly-wrap">
          ${months.map(([m, c]) => `
            <div class="month-bar-col">
              <div class="month-count">${c}</div>
              <div class="month-bar" style="height:${Math.round(c / maxM * 90)}px"></div>
              <div class="month-label">${m.slice(5)}</div>
            </div>`).join('')}
         </div>`
      : '<div class="empty-state"><p>No monthly data yet</p></div>';

  } catch (e) {
    showToast('Could not load analytics', 'error');
  }
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────
function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ─── INIT ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Populate user info in sidebar
  if (currentUser) {
    const initials = (currentUser.firstName?.[0] || '') + (currentUser.lastName?.[0] || currentUser.firstName?.[1] || '');
    document.getElementById('user-avatar').textContent = initials.toUpperCase() || 'U';
    document.getElementById('user-name').textContent = `${currentUser.firstName} ${currentUser.lastName || ''}`.trim();
    document.getElementById('user-email').textContent = currentUser.email;
  }
  loadDashboard();
});