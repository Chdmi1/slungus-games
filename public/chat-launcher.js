(() => {
  const gameFrame = document.querySelector('[data-game-frame]');
  const overlay = document.querySelector('[data-chat-overlay]');
  const chatFrame = document.querySelector('[data-chat-frame]');
  if (!gameFrame || !overlay || !chatFrame) return;

  function setOpen(open) {
    overlay.hidden = !open;
    if (open && !chatFrame.src) {
      chatFrame.src = '/games/slungus-chat.html?overlay=1';
    }
    if (open) chatFrame.focus();
    else gameFrame.focus();
  }

  function handleShortcut(event) {
    const target = event.target;
    if (event.key.toLowerCase() !== 'j' || event.repeat
      || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
      || target?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(overlay.hidden);
  }

  window.addEventListener('keydown', handleShortcut);
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin) return;
    if (event.source === gameFrame.contentWindow && event.data?.type === 'slungus-chat-open') {
      setOpen(true);
    } else if (event.source === chatFrame.contentWindow && event.data?.type === 'slungus-chat-close') {
      setOpen(false);
    }
  });
})();
