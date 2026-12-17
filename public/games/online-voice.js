(() => {
  const button = document.getElementById('voiceToggle');
  const status = document.getElementById('voiceStatus');
  if (!button || !status) return;

  let channel = null;
  let userId = '';
  let peerIds = () => [];
  let stream = null;
  let enabled = false;
  let micMuted = false;
  const remoteVoice = new Set();
  const connections = new Map();
  const audioElements = new Map();
  const pendingCandidates = new Map();

  const setStatus = (text) => { status.textContent = text; };

  function send(to, type, value = {}) {
    if (!channel) return;
    channel.send({
      type: 'broadcast',
      event: 'voice-signal',
      payload: { i: userId, to, type, ...value }
    }).catch(() => setStatus('Voice connection unavailable'));
  }

  function closePeer(id, forgetRemote = true) {
    const connection = connections.get(id);
    if (connection) connection.close();
    connections.delete(id);
    audioElements.get(id)?.remove();
    audioElements.delete(id);
    pendingCandidates.delete(id);
    if (forgetRemote) remoteVoice.delete(id);
  }

  function closeAll() {
    for (const id of connections.keys()) closePeer(id);
  }

  async function makeConnection(id) {
    let connection = connections.get(id);
    if (connection) return connection;
    connection = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });
    connections.set(id, connection);
    for (const track of stream.getTracks()) connection.addTrack(track, stream);
    connection.onicecandidate = (event) => {
      if (event.candidate) send(id, 'ice', { candidate: event.candidate.toJSON() });
    };
    connection.ontrack = (event) => {
      let audio = audioElements.get(id);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.playsInline = true;
        audio.className = 'voice-audio';
        document.body.append(audio);
        audioElements.set(id, audio);
      }
      audio.srcObject = event.streams[0] || new MediaStream([event.track]);
      audio.play().catch(() => setStatus('Tap voice to enable audio playback'));
    };
    connection.onconnectionstatechange = () => {
      if (connections.get(id) === connection && connection.connectionState === 'failed') {
        closePeer(id, false);
        setStatus('Voice connection failed; toggle voice to retry');
      }
    };
    return connection;
  }

  async function offerTo(id) {
    if (!enabled || !remoteVoice.has(id) || userId.localeCompare(id) >= 0 || connections.has(id)) return;
    try {
      const connection = await makeConnection(id);
      const offer = await connection.createOffer();
      await connection.setLocalDescription(offer);
      send(id, 'offer', { description: connection.localDescription.toJSON() });
    } catch {
      closePeer(id);
      setStatus('Could not start voice connection');
    }
  }

  function refresh() {
    const present = new Set(peerIds());
    for (const id of connections.keys()) {
      if (!present.has(id)) closePeer(id);
    }
    for (const id of remoteVoice) {
      if (!present.has(id)) remoteVoice.delete(id);
    }
    for (const id of present) send(id, 'query');
  }

  async function receive(message) {
    const payload = message && message.payload;
    if (!payload || payload.i === userId || !peerIds().includes(payload.i)
      || (payload.to && payload.to !== userId)) return;
    const id = payload.i;
    if (payload.type === 'query') {
      send(id, 'state', { enabled });
      return;
    }
    if (payload.type === 'state' && typeof payload.enabled === 'boolean') {
      if (payload.enabled) {
        remoteVoice.add(id);
        if (enabled) await offerTo(id);
      } else {
        closePeer(id);
      }
      return;
    }
    if (!enabled || !remoteVoice.has(id)) return;
    try {
      if (payload.type === 'offer' && payload.description?.type === 'offer'
        && typeof payload.description.sdp === 'string' && payload.description.sdp.length <= 150000) {
        const connection = await makeConnection(id);
        await connection.setRemoteDescription(payload.description);
        for (const candidate of pendingCandidates.get(id) || []) await connection.addIceCandidate(candidate);
        pendingCandidates.delete(id);
        const answer = await connection.createAnswer();
        await connection.setLocalDescription(answer);
        send(id, 'answer', { description: connection.localDescription.toJSON() });
      } else if (payload.type === 'answer' && payload.description?.type === 'answer'
        && typeof payload.description.sdp === 'string' && payload.description.sdp.length <= 150000) {
        const connection = connections.get(id);
        if (connection) {
          await connection.setRemoteDescription(payload.description);
          for (const candidate of pendingCandidates.get(id) || []) await connection.addIceCandidate(candidate);
          pendingCandidates.delete(id);
        }
      } else if (payload.type === 'ice' && typeof payload.candidate?.candidate === 'string'
        && payload.candidate.candidate.length <= 2048) {
        const connection = connections.get(id);
        if (connection?.remoteDescription) {
          await connection.addIceCandidate(payload.candidate);
        } else {
          const candidates = pendingCandidates.get(id) || [];
          if (candidates.length < 32) candidates.push(payload.candidate);
          pendingCandidates.set(id, candidates);
        }
      }
    } catch {
      closePeer(id);
      setStatus('Voice connection failed');
    }
  }

  async function toggleVoice() {
    if (enabled) {
      micMuted = !micMuted;
      stream?.getTracks().forEach((track) => { track.enabled = !micMuted; });
      button.textContent = micMuted ? 'Unmute mic' : 'Mute mic';
      setStatus(micMuted ? 'Mic muted' : 'Mic on');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      setStatus('Voice requires a supported browser on HTTPS');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      enabled = true;
      micMuted = false;
      button.textContent = 'Mute mic';
      setStatus('Mic on');
      send(null, 'state', { enabled: true });
      refresh();
      for (const id of remoteVoice) await offerTo(id);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      setStatus('Microphone permission was not granted');
    }
  }

  function attach(nextChannel, nextUserId, getPeerIds) {
    if (channel === nextChannel) {
      peerIds = getPeerIds;
      refresh();
      return;
    }
    detach();
    channel = nextChannel;
    userId = nextUserId;
    peerIds = getPeerIds;
    channel.on('broadcast', { event: 'voice-signal' }, receive);
    refresh();
  }

  function detach() {
    if (channel && enabled) send(null, 'state', { enabled: false });
    closeAll();
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    enabled = false;
    micMuted = false;
    channel = null;
    userId = '';
    remoteVoice.clear();
    button.textContent = 'Enable voice';
    setStatus('Voice off');
  }

  button.addEventListener('click', toggleVoice);
  window.SlungusVoice = { attach, refresh, detach };
  window.addEventListener('pagehide', detach);
})();
