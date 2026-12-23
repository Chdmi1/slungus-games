const escapeText = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
})[character]);

const gameCategories = ['Racing', 'Action', 'Puzzle', 'Arcade'];
let catalogGames = [];
let activeCategory = 'All';

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...options.headers }
  });
  const contentType = response.headers.get('content-type') || '';
  if (response.status !== 204 && !contentType.includes('application/json')) {
    throw new Error('Server login is unavailable on this static site. Log in from the homepage instead.');
  }
  const payload = response.status === 204 ? {} : await response.json();
  if (!response.ok) throw new Error(payload.error || 'Request failed. Please try again.');
  return payload;
}

async function renderNavigation() {
  const nav = document.querySelector('[data-auth-nav]');
  if (!nav) return;
  try {
    const { user } = await requestJson('/api/me');
    nav.innerHTML = user
      ? `<span class="nav-greeting">Hey, ${escapeText(user.username)}</span>
         <a class="button button-small button-outline" href="/upload">Upload game</a>
         <button class="nav-link nav-button" type="button" data-logout>Log out</button>`
      : '<a class="nav-link" href="/login">Log in</a><a class="button button-small button-primary" href="/signup">Join the arcade</a>';
    nav.querySelector('[data-logout]')?.addEventListener('click', async () => {
      await requestJson('/api/logout', { method: 'POST' });
      window.location.reload();
    });
  } catch {
    nav.hidden = true;
  }
}

function renderGameCards() {
  const grid = document.querySelector('[data-game-grid]');
  if (!grid) return;
  const count = document.querySelector('[data-game-count]');
  const games = activeCategory === 'All'
    ? catalogGames
    : catalogGames.filter((game) => game.category === activeCategory);
  count.textContent = activeCategory === 'All'
    ? `${games.length} ${games.length === 1 ? 'GAME' : 'GAMES'}`
    : `${games.length} ${games.length === 1 ? 'GAME' : 'GAMES'} IN ${activeCategory.toUpperCase()}`;
  if (!games.length) {
    const message = activeCategory === 'All'
      ? 'No games yet. Be the first to add one.'
      : `More ${escapeText(activeCategory.toLowerCase())} games are on the way.`;
    grid.innerHTML = `<div class="empty-state"><span class="empty-icon">✳</span><h3>The arcade is warming up</h3><p>${message}</p></div>`;
    return;
  }
  grid.innerHTML = games.map((game, index) => `
    <a class="game-card" href="${escapeText(game.staticHref || `/play/${encodeURIComponent(game.id)}`)}">
      <div class="game-art art-tone-${index % 4}">
        <img class="game-art-mark" src="/slungus-carrot.svg" alt="" loading="lazy">
        <span class="play-indicator" aria-hidden="true">▶</span>
      </div>
      <div class="game-card-body">
        <span class="game-category">${escapeText(game.category || 'Arcade')}</span>
        <div class="game-card-heading">
          <h3>${escapeText(game.title)}</h3>
          <span class="card-arrow" aria-hidden="true">↗</span>
        </div>
        <p>${escapeText(game.description || 'Jump in and give this community game a try.')}</p>
        <span class="game-creator">BY ${escapeText(game.creator)}</span>
      </div>
    </a>`).join('');
}

function setupCategoryFilters() {
  const filters = document.querySelector('[data-category-filters]');
  if (!filters) return;
  filters.innerHTML = ['All', ...gameCategories].map((category) => `
    <button class="category-filter" type="button" data-category="${category}" aria-pressed="${category === activeCategory}">
      ${category === 'All' ? 'All games' : escapeText(category)}
    </button>`).join('');
  filters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-category]');
    if (!button) return;
    activeCategory = button.dataset.category;
    filters.querySelectorAll('[data-category]').forEach((filter) => {
      filter.setAttribute('aria-pressed', String(filter === button));
    });
    renderGameCards();
  });
}

async function renderGames() {
  const grid = document.querySelector('[data-game-grid]');
  if (!grid) return;
  try {
    catalogGames = await requestJson('/api/games');
    renderGameCards();
  } catch {
    catalogGames = [{
      id: 'polydash',
      title: 'PolyDash — Time Trial',
      description: 'Race a low-poly circuit, hit every checkpoint, and chase your best time.',
      category: 'Racing',
      creator: 'Slungus Games',
      staticHref: './games/polydash.html'
    }];
    renderGameCards();
    document.querySelectorAll('[data-server-feature]').forEach((element) => { element.hidden = true; });
  }
}

function setupAuthForm() {
  const form = document.querySelector('[data-auth-form]');
  if (!form) return;
  const message = form.querySelector('[data-form-message]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    message.textContent = '';
    try {
      const fields = Object.fromEntries(new FormData(form));
      await requestJson(form.dataset.endpoint, {
        method: 'POST',
        body: JSON.stringify(fields)
      });
      window.location.assign('/');
    } catch (error) {
      message.textContent = error.message;
      button.disabled = false;
    }
  });
}

async function setupUploadForm() {
  const form = document.querySelector('[data-upload-form]');
  if (!form) return;
  const message = form.querySelector('[data-form-message]');
  const loginRequired = document.querySelector('[data-login-required]');
  try {
    const { user } = await requestJson('/api/me');
    if (!user) {
      loginRequired.hidden = false;
      form.hidden = true;
      return;
    }
  } catch {
    message.textContent = 'Could not verify your account. Please refresh.';
    form.hidden = true;
    return;
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    message.textContent = '';
    try {
      const payload = await requestJson('/api/games', {
        method: 'POST',
        body: new FormData(form)
      });
      window.location.assign(`/play/${encodeURIComponent(payload.id)}`);
    } catch (error) {
      message.textContent = error.message;
      button.disabled = false;
    }
  });
}

async function setupGamePlayer() {
  const frame = document.querySelector('[data-game-frame]');
  if (!frame) return;
  const title = document.querySelector('[data-play-title]');
  const id = decodeURIComponent(window.location.pathname.split('/').pop());
  try {
    const game = await requestJson(`/api/games/${encodeURIComponent(id)}`);
    title.textContent = game.title;
    frame.title = game.title;
    if (id === 'polydash') {
      window.addEventListener('message', (event) => {
        if (event.source !== frame.contentWindow || !event.data || typeof event.data !== 'object') return;
        if (event.data.type === 'polydash:load') {
          let best = null;
          try {
            const value = Number(localStorage.getItem('polydash.pb.v1'));
            if (Number.isFinite(value) && value > 0) best = value;
          } catch {
            return;
          }
          frame.contentWindow.postMessage({ type: 'polydash:best', best }, '*');
        } else if (event.data.type === 'polydash:save') {
          const time = Number(event.data.time);
          if (!Number.isFinite(time) || time <= 0 || time > 36000) return;
          try {
            const previous = Number(localStorage.getItem('polydash.pb.v1'));
            if (!previous || time < previous) localStorage.setItem('polydash.pb.v1', String(time));
            const best = Number(localStorage.getItem('polydash.pb.v1'));
            frame.contentWindow.postMessage({ type: 'polydash:best', best }, '*');
          } catch {
            return;
          }
        }
      });
    }
    frame.src = `/game-content/${encodeURIComponent(id)}`;
  } catch {
    title.textContent = 'Game unavailable';
    frame.remove();
    document.querySelector('[data-play-error]').hidden = false;
  }
}

renderNavigation();
setupCategoryFilters();
renderGames();
setupAuthForm();
setupUploadForm();
setupGamePlayer();
