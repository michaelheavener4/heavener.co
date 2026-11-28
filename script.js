const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
};

const formatRelative = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  const units = [
    [31536000, 'year'],
    [2592000, 'month'],
    [604800, 'week'],
    [86400, 'day'],
    [3600, 'hour'],
    [60, 'minute']
  ];
  for (const [size, label] of units) {
    const count = Math.floor(seconds / size);
    if (count >= 1) return `${count} ${label}${count === 1 ? '' : 's'} ago`;
  }
  return 'just now';
};

const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, (char) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  "'": '&#39;',
  '"': '&quot;'
}[char]));

const typeLabel = (event) => (event.private ? 'Private project' : ({
  PushEvent: 'Push',
  ProjectEvent: 'Project update',
  CreateEvent: 'Created',
  DeleteEvent: 'Deleted',
  PullRequestEvent: 'Pull request',
  IssuesEvent: 'Issue',
  IssueCommentEvent: 'Comment',
  WatchEvent: 'Starred',
  ForkEvent: 'Forked',
  ReleaseEvent: 'Release'
}[event.type] || String(event.type || '').replace('Event', '') || 'Activity'));

function initThemeToggle() {
  const button = document.querySelector('[data-theme-toggle]');
  const label = document.querySelector('[data-theme-label]');
  if (!button || !label) return;

  const sync = (theme) => {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    button.setAttribute('aria-pressed', String(isDark));
    button.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
    label.textContent = isDark ? 'Light' : 'Dark';
  };

  const current = document.documentElement.getAttribute('data-theme') || 'light';
  sync(current);

  button.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    sync(next);
    try {
      localStorage.setItem('hv-theme', next);
    } catch (_) {}
  });
}

function initClock() {
  const el = document.getElementById('hv-clock');
  if (!el) return;

  const tick = () => {
    try {
      el.textContent = `${new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'America/Los_Angeles'
      }).format(new Date())} PT`;
    } catch (_) {
      el.textContent = '';
    }
  };

  tick();
  setInterval(tick, 30000);
}

let hasLoadedGithubData = false;

async function loadGithubPage() {
  const root = document.querySelector('[data-github-root]');
  if (!root) return;

  const errorBanner = document.querySelector('[data-error-banner]');
  const updatedEl = document.querySelector('[data-updated]');

  if (errorBanner) {
    errorBanner.hidden = true;
    errorBanner.innerHTML = '';
  }

  try {
    const response = await fetch('/api/github', { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
    const data = await response.json();

    document.querySelector('[data-profile]').innerHTML = `
      <a href="${escapeHtml(data.profile.html_url)}" target="_blank" rel="noopener noreferrer">
        <img class="avatar" src="${escapeHtml(data.profile.avatar_url)}" alt="Avatar for ${escapeHtml(data.profile.name || data.profile.handle)}" width="76" height="76">
      </a>
      <div>
        <div class="profile-name">${escapeHtml(data.profile.name || data.profile.handle)}</div>
        <div class="profile-handle">@${escapeHtml(data.profile.handle)}</div>
        ${data.profile.bio ? `<p class="profile-bio">${escapeHtml(data.profile.bio)}</p>` : ''}
        <div class="profile-stats">
          <span>${escapeHtml(data.stats.repositories)} projects</span>
          <span>${escapeHtml(data.stats.public_repositories)} public</span>
          <span>${escapeHtml(data.stats.private_repositories)} private</span>
          <span>${escapeHtml(data.stats.stars)} stars</span>
          <span>${escapeHtml(data.profile.followers)} followers</span>
        </div>
      </div>`;

    document.querySelector('[data-project-count]').textContent = `${data.stats.repositories} projects, ${data.stats.private_repositories} private`;

    document.querySelector('[data-private-projects]').innerHTML = (data.private_projects || []).map((project) => `
      <article class="project-entry">
        <div>
          <div class="project-entry-head">
            <span>${escapeHtml(project.label)}</span>
            <span class="status-label">${escapeHtml(project.status || 'Active')}</span>
          </div>
          <h3>${escapeHtml(project.name)}</h3>
          <p>${escapeHtml(project.description)}</p>
        </div>
        <div class="project-entry-foot">
          <span>${escapeHtml(project.language || 'Software')}</span>
          <span>Updated ${escapeHtml(formatRelative(project.pushed_at || project.updated_at))}</span>
        </div>
      </article>`).join('') || '<div class="state-panel">No private projects listed right now.</div>';

    document.querySelector('[data-repos]').innerHTML = (data.repos || []).map((repo) => `
      <a class="project-entry ${repo.archived ? 'is-archived' : ''}" href="${escapeHtml(repo.html_url)}" target="_blank" rel="noopener noreferrer">
        <div>
          <div class="project-entry-head">
            <span>${escapeHtml(repo.language || 'Code')}${repo.archived ? ' · Archived' : ''}</span>
            <span class="status-label">GitHub</span>
          </div>
          <h3>${escapeHtml(repo.name)}</h3>
          <p>${escapeHtml(repo.description || 'No description yet.')}</p>
          ${(repo.topics || []).length ? `<div class="tags">${repo.topics.slice(0, 5).map((topic) => `<span class="tag">${escapeHtml(topic)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="project-entry-foot">
          <span>${escapeHtml(repo.stars)} stars &middot; ${escapeHtml(repo.forks)} forks</span>
          <span>${escapeHtml(formatRelative(repo.pushed_at))}</span>
        </div>
      </a>`).join('') || '<div class="state-panel">No public repositories returned.</div>';

    document.querySelector('[data-activity]').innerHTML = (data.activity || []).map((event) => `
      <div class="activity-item">
        <div class="activity-type">${escapeHtml(typeLabel(event))}</div>
        <div class="activity-body">${event.private ? `<strong>${escapeHtml(event.repo)}</strong>` : `<a href="${escapeHtml(event.repo_url)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(event.repo)}</strong></a>`}${event.detail ? `: <span class="activity-detail">${escapeHtml(event.detail)}</span>` : ''}</div>
        <div class="activity-time" title="${escapeHtml(formatDate(event.created_at))}">${escapeHtml(formatRelative(event.created_at))}</div>
      </div>`).join('') || '<div class="state-panel">No recent activity returned.</div>';

    hasLoadedGithubData = true;
    if (updatedEl) {
      updatedEl.textContent = `Updated ${formatRelative(data.generated_at)}`;
    }
  } catch (error) {
    if (updatedEl) updatedEl.textContent = hasLoadedGithubData ? 'Refresh failed (showing last loaded data)' : 'Feed unavailable';
    if (errorBanner) {
      errorBanner.hidden = false;
      errorBanner.innerHTML = `
        <div class="state-panel state-panel-error" role="alert">
          <div><strong>Could not load live GitHub data.</strong> ${escapeHtml(error.message)}</div>
          <button class="btn-secondary" type="button" data-retry-github>Retry feed</button>
        </div>`;
      const retryBtn = errorBanner.querySelector('[data-retry-github]');
      if (retryBtn) {
        retryBtn.addEventListener('click', () => {
          retryBtn.disabled = true;
          retryBtn.textContent = 'Retrying...';
          loadGithubPage();
        });
      }
    }
    if (!hasLoadedGithubData) {
      const fallback = '<div class="state-panel">Unavailable while GitHub feed cannot be reached.</div>';
      ['[data-profile]', '[data-private-projects]', '[data-repos]', '[data-activity]'].forEach((sel) => {
        const node = document.querySelector(sel);
        if (node) node.innerHTML = fallback;
      });
    }
  }
}

initThemeToggle();
initClock();

if (document.querySelector('[data-github-root]')) {
  loadGithubPage();
  setInterval(() => {
    if (!document.hidden) loadGithubPage();
  }, 120000);
}
