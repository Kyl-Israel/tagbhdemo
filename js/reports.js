import { db, fs, isConfigured } from './firebase.js';

const $ = (id) => document.getElementById(id);
const notice = $('reportsNotice');
const appRoot = $('reportsApp');
const list = $('reportsList');
const STATUS = { not_started: 'Not started', in_progress: 'In progress', resolved: 'Resolved' };
const PRIORITY = { low: 'Low', normal: 'Normal', urgent: 'Urgent' };
let reports = [];
let currentUser = null;
let unsubscribe = null;
let hasInitialSnapshot = false;
let alertResetTimer = null;

function normalizedEmail(value) { return String(value || '').trim().toLowerCase(); }
function assignedToCurrentAdmin(report) {
  const email = normalizedEmail(currentUser && currentUser.email);
  return Boolean(email) && normalizedEmail(report.assignedTo) === email;
}
function updateAssignedAlert(newAssignment = '') {
  const activeAssigned = reports.filter((report) => !report.archived && !report.spam && assignedToCurrentAdmin(report));
  const alert = $('assignedAlert');
  const title = $('assignedAlertTitle');
  const message = $('assignedAlertMessage');
  alert.hidden = activeAssigned.length === 0;
  if (!activeAssigned.length) {
    if (alertResetTimer) clearTimeout(alertResetTimer);
    alertResetTimer = null;
    return;
  }
  title.textContent = newAssignment ? 'New report assigned to you' : `${activeAssigned.length} report${activeAssigned.length === 1 ? '' : 's'} assigned to you`;
  message.textContent = newAssignment || `Your assigned reports are highlighted below. This alert stays here until the reports are reassigned, archived, or marked as spam.`;
  if (alertResetTimer) clearTimeout(alertResetTimer);
  if (newAssignment) {
    alertResetTimer = setTimeout(() => updateAssignedAlert(), 8000);
  }
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function dateText(value) {
  const date = value && typeof value.toDate === 'function' ? value.toDate() : value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : 'Date unavailable';
}
function reportSearchText(report) {
  return [report.id, report.subject, report.reporterName, report.reporterEmail, report.description].join(' ').toLowerCase();
}
function updateCategoryOptions() {
  const select = $('categoryFilter');
  const previous = select.value;
  const categories = Array.from(new Set(reports.map((report) => report.category).filter(Boolean))).sort();
  select.innerHTML = '<option value="all">All categories</option>' + categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('');
  if (categories.includes(previous)) select.value = previous;
}
function renderStats() {
  const active = reports.filter((report) => !report.archived && !report.spam);
  $('reportStats').innerHTML = [
    ['Not started', active.filter((report) => report.status === 'not_started').length, 'not-started'],
    ['In progress', active.filter((report) => report.status === 'in_progress').length, 'in-progress'],
    ['Resolved', active.filter((report) => report.status === 'resolved').length, 'resolved'],
    ['Urgent', active.filter((report) => report.priority === 'urgent').length, 'urgent']
  ].map(([label, count, kind]) => `<div class="report-stat report-stat--${kind}"><span>${label}</span><strong>${count}</strong></div>`).join('');
}
function filteredReports() {
  const query = $('reportSearch').value.trim().toLowerCase();
  const assignment = $('assignmentFilter').value;
  const status = $('statusFilter').value;
  const category = $('categoryFilter').value;
  const priority = $('priorityFilter').value;
  const sort = $('reportSort').value;
  return reports.filter((report) => {
    if (report.spam || (report.archived && !$('showArchived').checked)) return false;
    if (assignment === 'mine' && !assignedToCurrentAdmin(report)) return false;
    if (status !== 'all' && (report.status || 'not_started') !== status) return false;
    if (category !== 'all' && report.category !== category) return false;
    if (priority !== 'all' && (report.priority || 'normal') !== priority) return false;
    return !query || reportSearchText(report).includes(query);
  }).sort((a, b) => {
    if (sort === 'priority') return ({ urgent: 0, normal: 1, low: 2 }[a.priority || 'normal'] - ({ urgent: 0, normal: 1, low: 2 }[b.priority || 'normal'])) || (b.createdAtMs - a.createdAtMs);
    return sort === 'oldest' ? a.createdAtMs - b.createdAtMs : b.createdAtMs - a.createdAtMs;
  });
}
function render() {
  renderStats();
  updateAssignedAlert();
  const shown = filteredReports();
  if (!shown.length) {
    list.innerHTML = '<div class="reports-empty"><strong>No reports match these filters.</strong><span>Try changing a filter or check back later.</span></div>';
    return;
  }
  list.innerHTML = shown.map((report) => {
    const status = STATUS[report.status] ? report.status : 'not_started';
    const priority = PRIORITY[report.priority] ? report.priority : 'normal';
    const assignedToMe = assignedToCurrentAdmin(report);
    const related = report.houseId ? `<a class="report-house-link" href="index.html?house=${encodeURIComponent(report.houseId)}">Open related listing <span>(${escapeHtml(report.houseId)})</span></a>` : '';
    const email = String(report.reporterEmail || '');
    const contactEmail = escapeHtml(email || 'Not provided');
    return `<article class="report-card" data-report-id="${escapeHtml(report.id)}">
      <div class="report-card__top"><div><div class="report-card__badges">${assignedToMe ? '<span class="report-badge report-badge--assigned">Assigned to you</span>' : ''}<span class="report-badge report-badge--${status}">${STATUS[status]}</span><span class="report-badge report-badge--${priority}">${PRIORITY[priority]} priority</span><span class="report-category">${escapeHtml(report.category || 'Uncategorized')}</span></div>
      <h2>${escapeHtml(report.subject || 'Untitled report')}</h2><p class="report-card__meta">Submitted ${escapeHtml(dateText(report.createdAt))} · Ref ${escapeHtml(report.id)}</p></div>
      <label class="report-status-control">Status<select data-field="status"><option value="not_started" ${status === 'not_started' ? 'selected' : ''}>Not started</option><option value="in_progress" ${status === 'in_progress' ? 'selected' : ''}>In progress</option><option value="resolved" ${status === 'resolved' ? 'selected' : ''}>Resolved</option></select></label></div>
      <p class="report-description">${escapeHtml(report.description || '')}</p>${related}
      <div class="report-contact"><strong>${escapeHtml(report.reporterName || 'Reporter')}</strong><span>${contactEmail}</span></div>
      <div class="report-controls"><label>Priority <small>Admin-set urgency</small><select data-field="priority"><option value="low" ${priority === 'low' ? 'selected' : ''}>Low</option><option value="normal" ${priority === 'normal' ? 'selected' : ''}>Normal</option><option value="urgent" ${priority === 'urgent' ? 'selected' : ''}>Urgent</option></select></label>
      <div class="report-assignment"><span>Assigned to: <strong>${escapeHtml(report.assignedTo || 'Unassigned')}</strong></span><button class="btn btn--small btn--light" data-action="assign">Assign to me</button><div class="report-assign-other"><label>Assign to admin email<input type="email" data-field="assignee" placeholder="admin@example.com" maxlength="254"></label><button class="btn btn--small btn--light" data-action="assign-other">Assign</button></div></div></div>
      <label class="report-notes-label">Internal notes <textarea data-field="internalNotes" rows="3" maxlength="4000" placeholder="Visible to admins only">${escapeHtml(report.internalNotes || '')}</textarea></label>
      <div class="report-card__footer"><button class="btn btn--small btn--dark" data-action="save-notes">Save notes</button><button class="btn btn--small btn--line" data-action="copy-email" data-email="${escapeHtml(email)}" ${email ? '' : 'hidden'}>Copy email</button><button class="btn btn--small btn--line" data-action="archive">${report.archived ? 'Unarchive' : 'Archive'}</button><button class="btn btn--small btn--red" data-action="spam">Mark spam</button></div>
      <p class="report-card__message" role="status" aria-live="polite"></p></article>`;
  }).join('');
}
function setMessage(card, text, error = false) {
  const el = card.querySelector('.report-card__message');
  el.textContent = text;
  el.classList.toggle('is-error', error);
}
async function saveReport(card, updates, successText) {
  try {
    await fs.updateDoc(fs.doc(db, 'reports', card.dataset.reportId), { ...updates, updatedAt: fs.serverTimestamp(), updatedBy: currentUser.email || '' });
    setMessage(card, successText);
  } catch (error) {
    console.error('TAGBH: report update failed.', error);
    setMessage(card, 'Could not save. Check your connection and Firestore rules.', true);
  }
}
list.addEventListener('change', (event) => {
  const field = event.target.dataset.field;
  if (!field || !['status', 'priority'].includes(field)) return;
  const card = event.target.closest('[data-report-id]');
  saveReport(card, { [field]: event.target.value }, `${field === 'status' ? 'Status' : 'Priority'} updated.`);
});
list.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const card = button.closest('[data-report-id]');
  const report = reports.find((item) => item.id === card.dataset.reportId);
  if (!report) return;
  if (button.dataset.action === 'save-notes') return saveReport(card, { internalNotes: card.querySelector('[data-field="internalNotes"]').value.trim() }, 'Internal notes saved.');
  if (button.dataset.action === 'copy-email') {
    const email = button.dataset.email;
    if (!navigator.clipboard || !navigator.clipboard.writeText) return setMessage(card, `Copy this address: ${email}`, true);
    navigator.clipboard.writeText(email).then(() => setMessage(card, 'Reporter email copied.')).catch(() => setMessage(card, `Copy this address: ${email}`, true));
    return;
  }
  if (button.dataset.action === 'assign') return saveReport(card, { assignedTo: currentUser.email || 'Admin' }, 'Report assigned to you.');
  if (button.dataset.action === 'assign-other') {
    const input = card.querySelector('[data-field="assignee"]');
    if (!input.reportValidity()) return;
    return saveReport(card, { assignedTo: input.value.trim().toLowerCase() }, 'Report assigned.');
  }
  if (button.dataset.action === 'archive') return saveReport(card, { archived: !report.archived }, report.archived ? 'Report restored to the active queue.' : 'Report archived.');
  if (button.dataset.action === 'spam') return saveReport(card, { spam: true }, 'Report marked as spam.');
});
['reportSearch', 'assignmentFilter', 'statusFilter', 'categoryFilter', 'priorityFilter', 'reportSort', 'showArchived'].forEach((id) => $(id).addEventListener(id === 'reportSearch' ? 'input' : 'change', render));
$('showAssignedReports').addEventListener('click', () => {
  $('assignmentFilter').value = 'mine';
  render();
  list.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

function waitForUser() {
  if (window.TAGBH_USER_READY) return Promise.resolve(window.TAGBH_USER || null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 12000);
    document.addEventListener('tagbh:user', (event) => { clearTimeout(timer); resolve(event.detail || null); }, { once: true });
  });
}
async function start() {
  currentUser = await waitForUser();
  if (!currentUser || currentUser.role !== 'admin') {
    notice.textContent = 'This page is available to administrators only. Please sign in with an admin account.';
    return;
  }
  if (!isConfigured || !db) {
    notice.textContent = 'Firebase is not configured, so reports cannot be loaded.';
    return;
  }
  appRoot.hidden = false;
  notice.textContent = 'Loading reports…';
  try {
    unsubscribe = fs.onSnapshot(fs.query(fs.collection(db, 'reports'), fs.orderBy('createdAt', 'desc')), (snapshot) => {
      const previousAssignees = new Map(reports.map((report) => [report.id, normalizedEmail(report.assignedTo)]));
      let newlyAssignedSubject = '';
      if (hasInitialSnapshot) {
        for (const change of snapshot.docChanges()) {
          if (change.type !== 'modified') continue;
          const data = change.doc.data();
          const oldAssignee = previousAssignees.get(change.doc.id) || '';
          if (normalizedEmail(data.assignedTo) === normalizedEmail(currentUser.email) && oldAssignee !== normalizedEmail(currentUser.email)) {
            newlyAssignedSubject = String(data.subject || 'a support report');
            break;
          }
        }
      }
      reports = snapshot.docs.map((doc) => {
        const data = doc.data();
        const date = data.createdAt && typeof data.createdAt.toDate === 'function' ? data.createdAt.toDate().getTime() : 0;
        return { id: doc.id, ...data, createdAtMs: date };
      });
      updateCategoryOptions();
      render();
      hasInitialSnapshot = true;
      if (newlyAssignedSubject) updateAssignedAlert(`“${newlyAssignedSubject}” was assigned to you.`);
      notice.textContent = `${reports.length} report${reports.length === 1 ? '' : 's'} loaded.`;
    }, (error) => {
      console.error('TAGBH: reports could not be loaded.', error);
      notice.textContent = 'Could not load reports. Check Firestore rules and your connection.';
    });
  } catch (error) {
    console.error('TAGBH: reports query could not start.', error);
    notice.textContent = 'Could not load reports. Check Firestore rules and your connection.';
  }
}
window.addEventListener('pagehide', () => { if (unsubscribe) unsubscribe(); if (alertResetTimer) clearTimeout(alertResetTimer); });
start();