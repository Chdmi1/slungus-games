
(() => {
  const USERS_KEY = 'arcadeUsers';
  const CURRENT_USER_KEY = 'currentUser';
  const GUEST_USERNAME = 'Guest';
  const USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,24}$/;
  const DEVICE_WARNING = 'Warning: Accounts and high scores are saved on this device/browser only. Clearing browser data will erase your account—use Export Save below to back up or transfer your profile.';

  const authPanel = document.querySelector('[data-auth-panel]');
  const profilePanel = document.querySelector('[data-profile]');
  const guestPanel = document.querySelector('[data-guest-panel]');
  const authNav = document.querySelector('[data-auth-nav]');
  const importInput = document.querySelector('[data-import-input]');

  const games = [
    { id: 'polydash', name: 'PolyDash — Time Trial' },
    { id: 'mudwater', name: 'Mudwater: Sport Fishing' },
    { id: 'neon-drift', name: 'Neon Drift' },
    { id: 'tidecore', name: 'Tidecore' },
    { id: 'floppy-fletchers', name: 'Floppy Fletchers' },
    { id: 'minecraft-eaglercraft-1-8-8', name: 'Minecraft (Eaglercraft) 1.8.8' },
    { id: 'minecraft-eaglercraft-1-12-2', name: 'Minecraft (Eaglercraft) 1.12.2' }
  ];

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function validateAccount(account) {
    if (!isPlainObject(account)
      || typeof account.username !== 'string'
      || !USERNAME_PATTERN.test(account.username)
      || account.username.toLowerCase() === GUEST_USERNAME.toLowerCase()
      || typeof account.password !== 'string'
      || account.password.length < 1
      || account.password.length > 128
      || typeof account.totalPoints !== 'number'
      || !Number.isFinite(account.totalPoints)
      || account.totalPoints < 0
      || !isPlainObject(account.highScores)) {
      return false;
    }

    return Object.entries(account.highScores).every(([game, score]) =>
      game.length > 0 && game.length <= 100
      && typeof score === 'number' && Number.isFinite(score) && score >= 0
    );
  }

  function copyAccount(account) {
    const highScores = Object.create(null);

    for (const [game, score] of Object.entries(account.highScores)) {
      highScores[game] = score;
    }

    return {
      username: account.username,
      password: account.password,
      totalPoints: account.totalPoints,
      highScores
    };
  }

  function readUsers() {
    const stored = localStorage.getItem(USERS_KEY);

    if (stored === null) return Object.create(null);

    const parsed = JSON.parse(stored);

    if (!isPlainObject(parsed)) {
      throw new Error('Saved account data is invalid.');
    }

    const users = Object.create(null);

    for (const [key, account] of Object.entries(parsed)) {
      if (!validateAccount(account)) {
        throw new Error('Saved account data is invalid.');
      }

      users[key] = copyAccount(account);
    }

    return users;
  }

  function writeUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  function findUser(users, username) {
    const normalized = username.toLowerCase();

    return Object.entries(users).find(
      ([, account]) => account.username.toLowerCase() === normalized
    ) || null;
  }

  function setMessage(selector, text) {
    const element = document.querySelector(selector);

    if (element) element.textContent = text;
  }

  function setAuthView(view) {
    document.querySelectorAll('[data-auth-form]').forEach((form) => {
      form.hidden = form.dataset.authForm !== view;
    });

    document.querySelectorAll('[data-select-view]').forEach((button) => {
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.selectView === view)
      );
    });

    const heading = document.querySelector('[data-auth-heading]');

    if (heading) {
      heading.textContent = view === 'signup'
        ? 'Create your account'
        : 'Log in or create an account';
    }

    setMessage('[data-auth-message]', '');
  }

  function renderScores(account) {
    const list = document.querySelector('[data-high-scores]');

    if (!list) return;

    const scores = Object.entries(account.highScores);

    const relevantScores = games.filter((game) =>
      Object.hasOwn(account.highScores, game.id)
    );

    if (scores.length === 0) {
      list.innerHTML = '<li class="score-empty">No high scores saved yet.</li>';
      return;
    }

    const displayed = relevantScores.length > 0
      ? relevantScores
      : scores.map(([id]) => ({ id, name: id }));

    list.replaceChildren(...displayed.map((game) => {
      const item = document.createElement('li');
      const name = document.createElement('span');
      const score = document.createElement('strong');

      name.textContent = game.name;
      score.textContent = Number(
        account.highScores[game.id]
      ).toLocaleString();

      item.append(name, score);

      return item;
    }));
  }

  function renderNavigation(username) {
    if (!authNav) return;

    authNav.replaceChildren();

    const greeting = document.createElement('span');
    greeting.className = 'nav-greeting';
    greeting.textContent = username ? `Hey, ${username}` : 'Local profile';

    authNav.append(greeting);

    if (username) {
      const button = document.createElement('button');

      button.className = 'nav-link nav-button';
      button.type = 'button';
      button.dataset.logout = '';
      button.textContent = username === GUEST_USERNAME
        ? 'Switch account'
        : 'Log out';

      authNav.append(button);
    } else {
      const link = document.createElement('a');

      link.className = 'button button-small button-primary';
      link.href = '#account-area';
      link.textContent = 'Log in';

      authNav.append(link);
    }
  }

  function render() {
    const currentUsername = localStorage.getItem(CURRENT_USER_KEY);
    const users = readUsers();

    const match = currentUsername && currentUsername !== GUEST_USERNAME
      ? findUser(users, currentUsername)
      : null;

    if (currentUsername && currentUsername !== GUEST_USERNAME && !match) {
      localStorage.removeItem(CURRENT_USER_KEY);
    }

    const isGuest = currentUsername === GUEST_USERNAME;
    const isLoggedIn = Boolean(match);

    if (authPanel) authPanel.hidden = isGuest || isLoggedIn;
    if (profilePanel) profilePanel.hidden = !isLoggedIn;
    if (guestPanel) guestPanel.hidden = !isGuest;

    const heading = document.querySelector('[data-auth-heading]');

    if (heading) {
      heading.textContent = isLoggedIn
        ? 'Your arcade account'
        : isGuest
          ? 'Guest game launcher'
          : 'Log in or create an account';
    }

    renderNavigation(
      isLoggedIn
        ? match[1].username
        : isGuest
          ? GUEST_USERNAME
          : ''
    );

    if (isLoggedIn) {
      const account = match[1];

      const username = document.querySelector('[data-profile-username]');
      const points = document.querySelector('[data-total-points]');

      if (username) username.textContent = account.username;

      if (points) {
        points.textContent = account.totalPoints.toLocaleString();
      }

      renderScores(account);
    }
  }

  function setCurrentUser(username) {
    localStorage.setItem(CURRENT_USER_KEY, username);
    render();
  }

  function displayError(selector, error) {
    setMessage(
      selector,
      error instanceof Error
        ? error.message
        : 'Something went wrong. Please try again.'
    );
  }

  document.querySelectorAll('[data-select-view]').forEach((button) => {
    button.addEventListener('click', () => {
      setAuthView(button.dataset.selectView);
    });
  });

  document.querySelectorAll('[data-auth-form]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();

      const fields = new FormData(form);
      const username = String(fields.get('username') || '').trim();
      const password = String(fields.get('password') || '');
      const message = '[data-auth-message]';

      try {
        const users = readUsers();

        if (form.dataset.authForm === 'signup') {
          if (
            !USERNAME_PATTERN.test(username)
            || username.toLowerCase() === GUEST_USERNAME.toLowerCase()
          ) {
            throw new Error(
              'Choose a username with 3–24 letters, numbers, _ or -, other than Guest.'
            );
          }

          if (password.length < 10 || password.length > 128) {
            throw new Error(
              'Your password must be between 10 and 128 characters.'
            );
          }

          if (findUser(users, username)) {
            throw new Error(
              'That username is already in use on this device.'
            );
          }

          users[username] = {
            username,
            password,
            totalPoints: 0,
            highScores: Object.create(null)
          };

          writeUsers(users);
          setCurrentUser(username);
        } else {
          const found = findUser(users, username);

          if (!found || found[1].password !== password) {
            throw new Error('Incorrect username or password.');
          }

          setCurrentUser(found[1].username);
        }

        setMessage('[data-profile-message]', '');
      } catch (error) {
        displayError(message, error);
      }
    });
  });

  const guestButton = document.querySelector('[data-play-guest]');

  if (guestButton) {
    guestButton.addEventListener('click', () => {
      try {
        setCurrentUser(GUEST_USERNAME);
      } catch (error) {
        displayError('[data-auth-message]', error);
      }
    });
  }

  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-logout]')) return;

    try {
      localStorage.removeItem(CURRENT_USER_KEY);
      render();
    } catch (error) {
      displayError('[data-profile-message]', error);
    }
  });

  document.querySelectorAll('[data-import]').forEach((button) => {
    button.addEventListener('click', () => {
      if (!importInput) return;

      importInput.value = '';
      importInput.click();
    });
  });

  if (importInput) {
    importInput.addEventListener('change', async () => {
      const file = importInput.files && importInput.files[0];

      if (!file) return;

      try {
        if (file.size > 1024 * 1024) {
          throw new Error('Save files must be smaller than 1 MB.');
        }

        const account = JSON.parse(await file.text());

        if (!validateAccount(account)) {
          throw new Error('This file is not a valid arcade save.');
        }

        const users = readUsers();
        const existing = findUser(users, account.username);

        if (existing) delete users[existing[0]];

        const importedAccount = copyAccount(account);

        users[importedAccount.username] = importedAccount;

        writeUsers(users);
        setCurrentUser(importedAccount.username);

        setMessage(
          '[data-profile-message]',
          'Save imported successfully.'
        );
      } catch (error) {
        displayError(
          profilePanel && profilePanel.hidden
            ? '[data-auth-message]'
            : '[data-profile-message]',
          error
        );
      }
    });
  }

  const exportButton = document.querySelector('[data-export]');

  if (exportButton) {
    exportButton.addEventListener('click', () => {
      try {
        const users = readUsers();
        const currentUsername = localStorage.getItem(CURRENT_USER_KEY);
        const match = currentUsername && findUser(users, currentUsername);

        if (!match) {
          throw new Error('Log in before exporting a save.');
        }

        const blob = new Blob(
          [JSON.stringify(match[1], null, 2)],
          { type: 'application/json' }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        link.href = url;
        link.download = `${match[1].username}-arcade-save.json`;
        link.click();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (error) {
        displayError('[data-profile-message]', error);
      }
    });
  }

  try {
    render();

    if (authPanel && !authPanel.hidden) {
      setAuthView('login');
    }
  } catch (error) {
    displayError('[data-auth-message]', error);
  }
})();
