(() => {
  let overlay = null;
  let chatFrame = null;

  function openChat() {
    if (window.parent !== window) {
      window.parent.postMessage({ type: 'slungus-chat-open' }, '*');
      return;
    }
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(8,10,16,.86)';
      chatFrame = document.createElement('iframe');
      chatFrame.title = 'Slungus Chat';
      chatFrame.allow = 'microphone';
      chatFrame.src = './slungus-chat.html?overlay=1';
      chatFrame.style.cssText = 'width:100%;height:100%;border:0';
      overlay.append(chatFrame);
      document.body.append(overlay);
      chatFrame.addEventListener('load', () => chatFrame.focus());
      window.addEventListener('message', (message) => {
        if (message.source !== chatFrame.contentWindow || message.data?.type !== 'slungus-chat-close') return;
        overlay.hidden = true;
        document.body.tabIndex = -1;
        document.body.focus();
      });
    } else {
      overlay.hidden = !overlay.hidden;
    }
    if (!overlay.hidden) chatFrame.focus();
  }

  window.addEventListener('keydown', (event) => {
    const target = event.target;
    if (event.key.toLowerCase() !== 'j' || event.repeat
      || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
      || target?.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    event.preventDefault();
    event.stopPropagation();
    openChat();
  }, true);
})();
