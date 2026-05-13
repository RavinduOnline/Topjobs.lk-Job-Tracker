const faSelect = document.getElementById('faSelect');
const statusSelect = document.getElementById('statusSelect');
const openingSelect = document.getElementById('openingSelect');
const fetchButton = document.getElementById('fetchButton');
const jobsContainer = document.getElementById('jobs');
const statusElement = document.getElementById('status');
const infoElement = document.getElementById('info');

const STORAGE_KEY = 'topjobsJobHistory';
const APPLIED_KEY = 'topjobsApplied';
const CHANGE_LOG_KEY = 'topjobsChangeLog';

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch (err) {
    return {};
  }
}

function saveHistory(history) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}

function getAppliedJobs() {
  try {
    return JSON.parse(localStorage.getItem(APPLIED_KEY) || '{}');
  } catch (err) {
    return {};
  }
}

function markJobAsApplied(ref) {
  const applied = getAppliedJobs();
  applied[ref] = !applied[ref]; // Toggle
  localStorage.setItem(APPLIED_KEY, JSON.stringify(applied));
  return applied[ref];
}

function getChangeLog() {
  try {
    return JSON.parse(localStorage.getItem(CHANGE_LOG_KEY) || '{}');
  } catch (err) {
    return {};
  }
}

function makeJobKey(job) {
  if (job.ref && job.ref.trim()) {
    return `ref:${job.ref.trim()}`;
  }
  const normalizedTitle = (job.title || '').trim().replace(/\s+/g, ' ');
  const normalizedEmployer = (job.employer || '').trim().replace(/\s+/g, ' ');
  const normalizedOpening = (job.openingDate || '').trim();
  const normalizedClosing = (job.closingDate || '').trim();
  return `job:${normalizedTitle}|${normalizedEmployer}|${normalizedOpening}|${normalizedClosing}`;
}

function addToChangeLog(jobKey, job, changeType, diff = null) {
  const log = getChangeLog();
  if (!log[jobKey]) log[jobKey] = [];
  log[jobKey].push({
    timestamp: new Date().toISOString(),
    type: changeType, // 'new', 'changed', 'applied'
    fields: { title: job.title, employer: job.employer, status: job.status, openingDate: job.openingDate, closingDate: job.closingDate },
    diff,
  });
  localStorage.setItem(CHANGE_LOG_KEY, JSON.stringify(log));
}

function humanizeFieldName(field) {
  const labels = {
    openingDate: 'Opening date',
    closingDate: 'Closing date',
    title: 'Title',
    employer: 'Employer',
    status: 'Status',
  };
  return labels[field] || field;
}

function formatChangeDiff(diff) {
  if (!diff || Object.keys(diff).length === 0) return '';
  return Object.entries(diff)
    .map(([field, values]) => {
      const label = humanizeFieldName(field);
      return `${label}: "${values.oldValue || 'N/A'}" → "${values.newValue || 'N/A'}"`;
    })
    .join('; ');
}

function getJobChangeHistory(jobKey) {
  const log = getChangeLog();
  return log[jobKey] || [];
}

function cleanupOldJobs() {
  const history = loadHistory();
  const applied = getAppliedJobs();
  const now = new Date().getTime();
  const fortyDaysMs = 40 * 24 * 60 * 60 * 1000;
  let cleaned = false;

  Object.keys(history).forEach((ref) => {
    const lastSeen = new Date(history[ref].lastSeen).getTime();
    // Don't cleanup jobs that are marked as applied
    if (!applied[ref] && now - lastSeen > fortyDaysMs) {
      delete history[ref];
      cleaned = true;
    }
  });

  if (cleaned) {
    saveHistory(history);
    const log = getChangeLog();
    Object.keys(log).forEach((ref) => {
      if (!history[ref]) delete log[ref];
    });
    localStorage.setItem(CHANGE_LOG_KEY, JSON.stringify(log));
  }
}

function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}

function showNotification(title, options = {}) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { icon: '/favicon.ico', ...options });
  }
}

function compareJob(job, stored) {
  const changed = [];
  if (!stored) return { status: 'new', changed };
  if (job.status !== stored.status) changed.push('status');
  if (job.openingDate !== stored.openingDate) changed.push('openingDate');
  if (job.closingDate !== stored.closingDate) changed.push('closingDate');
  if (job.title !== stored.title) changed.push('title');
  if (job.employer !== stored.employer) changed.push('employer');
  return { status: changed.length ? 'changed' : 'same', changed };
}

function getOpeningLabel(openingDate) {
  const parsed = new Date(openingDate);
  if (Number.isNaN(parsed.getTime())) return 'Unknown';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  parsed.setHours(0, 0, 0, 0);

  if (parsed.getTime() === today.getTime()) return 'Today';
  if (parsed.getTime() === tomorrow.getTime()) return 'Tomorrow';
  return 'Other';
}

async function fetchJobs() {
  const fa = faSelect.value;
  const jst = statusSelect.value;
  const opening = openingSelect.value;
  const url = `/api/jobs?fa=${encodeURIComponent(fa)}&jst=${encodeURIComponent(jst)}&opening=${encodeURIComponent(opening)}`;

  statusElement.textContent = 'Loading jobs...';
  infoElement.textContent = 'Tracking job history in local storage...';
  fetchButton.disabled = true;
  jobsContainer.innerHTML = '';

  try {
    cleanupOldJobs(); // Clean up jobs older than 40 days
    
    const response = await fetch(url);
    if (!response.ok) {
      const body = await response.json();
      throw new Error(body.error || 'Unable to fetch jobs');
    }

    const data = await response.json();
    statusElement.textContent = `Found ${data.jobCount} jobs for ${data.category}`;

    if (!data.jobs.length) {
      jobsContainer.innerHTML = '<p>No jobs returned.</p>';
      saveHistory({});
      return;
    }

    const history = loadHistory();
    const applied = getAppliedJobs();
    const nextHistory = {};
    let newCount = 0, changedCount = 0;

    const cards = data.jobs.map((job) => {
      const jobKey = makeJobKey(job);
      let storedJob = history[jobKey];

      if (!storedJob) {
        // Fallback: if the ref changed or ref was missing, try to find same job by stable fields.
        storedJob = Object.values(history).find((stored) =>
          stored.title === job.title &&
          stored.employer === job.employer &&
          stored.openingDate === job.openingDate &&
          stored.closingDate === job.closingDate &&
          stored.town === job.town
        );
      }

      const { status: compareStatus, changed } = compareJob(job, storedJob);
      
      // Track changes in log
      if (compareStatus === 'new') {
        newCount++;
        addToChangeLog(jobKey, job, 'new');
        showNotification(`New Job: ${job.title}`, { body: job.employer });
      } else if (compareStatus === 'changed') {
        changedCount++;
        const diff = changed.reduce((acc, field) => {
          acc[field] = {
            oldValue: storedJob?.[field] ?? '',
            newValue: job[field] ?? '',
          };
          return acc;
        }, {});
        addToChangeLog(jobKey, job, 'changed', diff);
        showNotification(`Job Updated: ${job.title}`, { body: `Changes: ${changed.map(humanizeFieldName).join(', ')}` });
      }

      const statusClass = job.status === 'OPEN' ? 'badge-open' : job.status === 'CLOSED' ? 'badge-closed' : 'badge-unknown';
      const statusBadge = `<span class="badge ${statusClass}">${job.status || 'UNKNOWN'}</span>`;
      const openingLabel = getOpeningLabel(job.openingDate);
      const openingLabelClass = openingLabel === 'Tomorrow' ? 'badge-info' : openingLabel === 'Today' ? 'badge-open' : 'badge-unknown';
      const openingBadge = `<span class="badge ${openingLabelClass}">${openingLabel}</span>`;
      const changeBadge = compareStatus === 'new'
        ? `<span class="badge badge-new">New</span>`
        : compareStatus === 'changed'
          ? `<span class="badge badge-change">Changed</span>`
          : '';
      
      const isApplied = applied[job.ref];
      const appliedClass = isApplied ? 'applied-job' : '';
      const appliedBadge = isApplied ? `<span class="badge badge-applied">Applied</span>` : '';

      const detailNote = job.openingTime === 'Not available' ? '' : `<div><strong>Time</strong><br>${job.openingTime}</div>`;
      const linkHtml = job.detailUrl ? `<a href="${job.detailUrl}" target="_blank" rel="noopener noreferrer">View details</a>` : 'No detail URL';

      // Build change history display
      const changeHistory = getJobChangeHistory(jobKey);
      const historyHtml = changeHistory.length > 0 ? `
        <details class="change-history">
          <summary>Change History (${changeHistory.length})</summary>
          <ul>
            ${changeHistory.map(entry => `
              <li>
                <strong>${new Date(entry.timestamp).toLocaleString()}</strong>: ${entry.type}
                ${entry.diff ? `<div class="change-diff">${formatChangeDiff(entry.diff)}</div>` : ''}
              </li>
            `).join('')}
          </ul>
        </details>
      ` : '';

      nextHistory[jobKey] = {
        title: job.title,
        employer: job.employer,
        status: job.status,
        openingDate: job.openingDate,
        closingDate: job.closingDate,
        town: job.town,
        openingTime: job.openingTime,
        lastSeen: new Date().toISOString(),
        firstSeen: storedJob?.firstSeen || new Date().toISOString(),
      };

      return `
        <article class="job-card ${appliedClass}" data-ref="${job.ref}">
          <div class="job-card-header">
            <div>
              <h2>${job.title || 'Untitled job'}</h2>
              <h3>${job.employer || 'Unknown employer'}</h3>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              ${statusBadge}
              ${openingBadge}
              ${changeBadge}
              ${appliedBadge}
            </div>
          </div>
          <div class="job-card-meta">
            <div><strong>Ref</strong><br>${job.ref || 'N/A'}</div>
            <div><strong>Town</strong><br>${job.town || 'N/A'}</div>
            <div><strong>Opening</strong><br>${job.openingDate || 'N/A'}</div>
            ${detailNote}
            <div><strong>Closing</strong><br>${job.closingDate || 'N/A'}</div>
          </div>
          <p>${job.description || 'No description available.'}</p>
          ${historyHtml}
          <div class="job-card-actions">
            <button class="apply-btn" data-ref="${job.ref}">Mark as Applied</button>
            ${linkHtml}
          </div>
        </article>
      `;
    });

    saveHistory(nextHistory);
    jobsContainer.innerHTML = cards.join('');

    // Attach event listeners to apply buttons
    document.querySelectorAll('.apply-btn').forEach((btn) => {
      btn.addEventListener('click', function () {
        const ref = this.dataset.ref;
        const isApplied = markJobAsApplied(ref);
        const card = document.querySelector(`[data-ref="${ref}"]`);
        if (isApplied) {
          card.classList.add('applied-job');
          this.textContent = 'Applied ✓';
        } else {
          card.classList.remove('applied-job');
          this.textContent = 'Mark as Applied';
        }
      });
    });

    // Update info with summary
    let infoText = `Tracking: ${Object.keys(nextHistory).length} jobs`;
    if (newCount > 0) infoText += ` | ${newCount} New`;
    if (changedCount > 0) infoText += ` | ${changedCount} Changed`;
    const appliedCount = Object.keys(applied).filter(ref => applied[ref]).length;
    if (appliedCount > 0) infoText += ` | <strong style="color: #059669; font-weight: 700;">${appliedCount} Applied</strong>`;
    infoElement.innerHTML = infoText;

  } catch (error) {
    statusElement.textContent = `Error: ${error.message}`;
    jobsContainer.innerHTML = `<pre>${error.stack || error.message}</pre>`;
  } finally {
    fetchButton.disabled = false;
  }
}

fetchButton.addEventListener('click', fetchJobs);
window.addEventListener('DOMContentLoaded', () => {
  requestNotificationPermission();
  fetchJobs();
});
