(() => {
  'use strict';

  const SUPABASE_URL = 'https://kwhadnipnjgbakurwzix.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_nLvNRmAgpoZ29WzW7oiJ8A_0NObZ5Ya';
  const client = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY, {
    realtime: { params: { eventsPerSecond: 10 } }
  });
  const $ = (selector) => document.querySelector(selector);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const state = {
    user: null,
    username: '',
    friends: [],
    requests: [],
    rooms: [],
    roomMembers: new Map(),
    profiles: new Map(),
    room: null,
    roomChannel: null,
    roomChannelReady: false,
    friendChannel: null,
    roomGeneration: 0,
    messageIds: new Set(),
    call: null,
    incoming: null,
    queuedCandidates: []
  };
  const toast = (text) => {
    const node = $('[data-toast]');
    node.textContent = text;
    node.style.display = 'block';
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { node.style.display = 'none'; }, 3200);
  };
  const errorText = (error) => error?.message || 'Something went wrong. Please try again.';
  const profileName = (id) => state.profiles.get(id) || 'Slungus user';
  const avatar = (name) => (name.trim()[0] || '?').toUpperCase();
  const isOverlay = new URLSearchParams(location.search).has('overlay');

  function closeChat() {
    if (isOverlay) parent.postMessage({ type: 'slungus-chat-close' }, location.origin);
    else location.href = '../index.html';
  }

  function showWelcome(title, description, buttonText = 'Add a friend') {
    $('[data-room-title]').textContent = title;
    $('[data-room-subtitle]').textContent = description;
    $('[data-welcome]').hidden = false;
    $('[data-messages]').hidden = true;
    $('[data-message-form]').hidden = true;
    $('[data-call]').disabled = true;
    $('[data-welcome-add]').textContent = buttonText;
  }

  function messageRow(message) {
    if (state.messageIds.has(message.id)) return;
    state.messageIds.add(message.id);
    const mine = message.sender_id === state.user.id;
    const name = mine ? state.username : profileName(message.sender_id);
    const row = el('article', `message${mine ? ' mine' : ''}`);
    const icon = el('span', 'avatar', avatar(name));
    const body = el('div', 'message-body');
    const metadata = el('div', 'message-meta');
    const sender = el('strong', '', name);
    const date = new Date(message.created_at);
    const time = el('time', '', Number.isNaN(date.getTime())
      ? '' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    const text = el('div', '', message.body);
    metadata.append(sender, time);
    body.append(metadata, text);
    row.append(icon, body);
    $('[data-messages]').append(row);
    $('[data-messages]').scrollTop = $('[data-messages]').scrollHeight;
  }

  function roomLabel(room) {
    if (room.kind === 'dm') {
      const peerId = (state.roomMembers.get(room.id) || []).find((id) => id !== state.user.id);
      return profileName(peerId);
    }
    return room.name;
  }

  function roomButton(room, active = false) {
    const button = el('button', `room-row${active ? ' active' : ''}`);
    button.type = 'button';
    button.dataset.roomId = room.id;
    const name = roomLabel(room);
    button.append(el('span', 'avatar', avatar(name)));
    const text = el('span', 'room-text');
    text.append(el('span', 'room-name', name));
    text.append(el('span', 'room-kind', room.kind === 'dm' ? 'Direct message' : room.kind));
    button.append(text);
    return button;
  }

  function renderRooms() {
    const direct = $('[data-dm-list]');
    const servers = $('[data-server-list]');
    direct.replaceChildren();
    servers.replaceChildren();
    const conversations = state.rooms.filter((room) => room.kind !== 'server');
    const serverRooms = state.rooms.filter((room) => room.kind === 'server');
    if (!conversations.length) direct.append(el('p', 'empty-note', 'No conversations yet. Add a friend or create a group.'));
    conversations.forEach((room) => direct.append(roomButton(room, state.room?.id === room.id)));
    serverRooms.forEach((room) => {
      const button = el('button', `server-button${state.room?.id === room.id ? ' selected' : ''}`, avatar(room.name));
      button.type = 'button';
      button.title = room.name;
      button.dataset.roomId = room.id;
      servers.append(button);
    });
    const currentServer = state.room?.kind === 'server' ? state.room : null;
    $('.server-rooms').hidden = !currentServer;
    if (currentServer) {
      $('[data-server-name]').textContent = currentServer.name.toUpperCase();
      $('[data-server-room-list]').replaceChildren(roomButton(currentServer, true));
    }
  }

  function renderRequests() {
    const list = $('[data-request-list]');
    const incoming = state.requests.filter((request) => request.to_user === state.user.id && request.status === 'pending');
    $('[data-request-count]').textContent = String(incoming.length);
    list.replaceChildren();
    if (!incoming.length) list.append(el('p', 'empty-note', 'No pending friend requests.'));
    incoming.forEach((request) => {
      const row = el('div', 'request-row');
      const name = profileName(request.from_user);
      row.append(el('span', 'avatar', avatar(name)));
      row.append(el('span', 'room-text', name));
      const actions = el('span', 'request-actions');
      const accept = el('button', '', '✓');
      accept.type = 'button';
      accept.title = 'Accept request';
      accept.dataset.accept = request.id;
      const decline = el('button', '', '×');
      decline.type = 'button';
      decline.title = 'Decline request';
      decline.dataset.decline = request.id;
      actions.append(accept, decline);
      row.append(actions);
      list.append(row);
    });
  }

  function renderFriends() {
    const list = $('[data-friend-list]');
    $('[data-friend-count]').textContent = String(state.friends.length);
    list.replaceChildren();
    if (!state.friends.length) {
      list.append(el('p', 'empty-note', 'Your friends will appear here.'));
      return;
    }
    state.friends.forEach((id) => {
      const friend = el('button', 'room-row friend-row');
      friend.type = 'button';
      friend.dataset.friendId = id;
      const name = profileName(id);
      friend.append(el('span', 'avatar', avatar(name)));
      const text = el('span', 'room-text');
      text.append(el('span', 'room-name', name));
      text.append(el('span', 'room-kind', 'Open direct message'));
      friend.append(text);
      list.append(friend);
    });
  }

  async function loadFriendsAndRequests() {
    const { data, error } = await client.from('slungus_friend_requests')
      .select('id,from_user,to_user,status,created_at')
      .or(`from_user.eq.${state.user.id},to_user.eq.${state.user.id}`);
    if (error) throw error;
    state.requests = data || [];
    state.friends = state.requests.filter((request) => request.status === 'accepted')
      .map((request) => request.from_user === state.user.id ? request.to_user : request.from_user);
    const ids = new Set(state.requests.flatMap((request) => [request.from_user, request.to_user]));
    ids.add(state.user.id);
    if (ids.size) {
      const { data: profiles, error: profileError } = await client.from('profiles')
        .select('id,username').in('id', [...ids]);
      if (profileError) throw profileError;
      (profiles || []).forEach((profile) => state.profiles.set(profile.id, profile.username));
    }
    renderRequests();
    renderFriends();
  }

  async function loadRooms() {
    const { data: memberships, error: membershipError } = await client.from('slungus_chat_room_members')
      .select('room_id,user_id').eq('user_id', state.user.id);
    if (membershipError) throw membershipError;
    const ids = (memberships || []).map((membership) => membership.room_id);
    if (!ids.length) {
      state.rooms = [];
      state.roomMembers.clear();
      renderRooms();
      return;
    }
    const [{ data: rooms, error: roomError }, { data: allMembers, error: allMembersError }] = await Promise.all([
      client.from('slungus_chat_rooms').select('id,kind,name,owner_id,invite_code,created_at').in('id', ids),
      client.from('slungus_chat_room_members').select('room_id,user_id').in('room_id', ids)
    ]);
    if (roomError) throw roomError;
    if (allMembersError) throw allMembersError;
    state.rooms = rooms || [];
    state.roomMembers = new Map(state.rooms.map((room) => [
      room.id,
      (allMembers || []).filter((member) => member.room_id === room.id).map((member) => member.user_id)
    ]));
    const profileIds = new Set([...state.roomMembers.values()].flat());
    profileIds.add(state.user.id);
    if (profileIds.size) {
      const { data: profiles, error: profileError } = await client.from('profiles')
        .select('id,username').in('id', [...profileIds]);
      if (profileError) throw profileError;
      (profiles || []).forEach((profile) => state.profiles.set(profile.id, profile.username));
    }
    renderRooms();
  }

  function subscribeToFriendChanges() {
    let refreshTimer;
    const refresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(async () => {
        try {
          await Promise.all([loadFriendsAndRequests(), loadRooms()]);
        } catch (error) {
          console.error('Could not refresh friend requests.', error);
          toast(errorText(error));
        }
      }, 150);
    };
    state.friendChannel = client.channel(`slungus-friends:${state.user.id}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'slungus_friend_requests', filter: `from_user=eq.${state.user.id}`
      }, refresh)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'slungus_friend_requests', filter: `to_user=eq.${state.user.id}`
      }, refresh);
    state.friendChannel.subscribe((status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn('Friend request updates are unavailable.');
      }
    });
  }

  async function closeRoomChannel() {
    state.roomGeneration += 1;
    const channel = state.roomChannel;
    state.roomChannel = null;
    state.roomChannelReady = false;
    updateCallButton('Call');
    if (channel) {
      const result = await client.removeChannel(channel);
      if (result !== 'ok') console.warn('Could not close the previous chat room channel.', result);
    }
  }

  async function selectRoom(room) {
    if (state.room?.id === room.id && state.roomChannel) return;
    endCall();
    await closeRoomChannel();
    state.room = room;
    const generation = state.roomGeneration;
    renderRooms();
    state.messageIds.clear();
    $('[data-messages]').replaceChildren();
    $('[data-welcome]').hidden = true;
    $('[data-messages]').hidden = false;
    $('[data-message-form]').hidden = false;
    $('[data-room-title]').textContent = roomLabel(room);
    $('[data-room-subtitle]').textContent = room.kind === 'dm' ? 'Direct messages are private to this room' : `${room.kind} · ${room.name}`;
    updateCallButton('Call');
    const { data: messages, error } = await client.from('slungus_chat_messages')
      .select('id,room_id,sender_id,body,created_at')
      .eq('room_id', room.id).order('created_at', { ascending: true }).limit(100);
    if (error) throw error;
    if (generation !== state.roomGeneration) return;
    (messages || []).forEach(messageRow);
    const channel = client.channel(`slungus-room:${room.id}`, {
      config: { private: true, broadcast: { self: false, ack: true } }
    });
    state.roomChannel = channel;
    channel.on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'slungus_chat_messages', filter: `room_id=eq.${room.id}`
    }, (payload) => {
      if (generation === state.roomGeneration) messageRow(payload.new);
    });
    channel.on('broadcast', { event: 'voice-signal' }, ({ payload }) => {
      if (generation === state.roomGeneration) receiveSignal(payload).catch((error) => {
        console.error('Voice call signaling failed.', error);
        toast('Voice call connection failed.');
      });
    });
    channel.subscribe((status) => {
      if (generation !== state.roomGeneration) return;
      if (status === 'SUBSCRIBED') {
        state.roomChannelReady = true;
        updateCallButton('Call');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        state.roomChannelReady = false;
        updateCallButton('Call');
        toast('Could not connect to this chat room.');
      }
    });
    document.querySelector('.app').dataset.showSidebar = 'false';
  }

  async function openFriendDm(userId) {
    const { data, error } = await client.rpc('open_slungus_dm', { target_user: userId });
    if (error) throw error;
    await loadRooms();
    const room = state.rooms.find((entry) => entry.id === data);
    if (!room) throw new Error('The direct message was created but could not be loaded.');
    await selectRoom(room);
  }

  function showDialog(title, fields, submitLabel, onSubmit) {
    const dialog = $('[data-dialog]');
    const form = $('[data-dialog-form]');
    const container = $('[data-dialog-fields]');
    container.replaceChildren();
    $('[data-dialog-title]').textContent = title;
    $('[data-dialog-submit]').textContent = submitLabel;
    $('[data-dialog-error]').textContent = '';
    fields.forEach((field) => {
      const label = el('label', 'dialog-label', field.label);
      const input = el('input', 'dialog-input');
      input.name = field.name;
      input.type = field.type || 'text';
      input.maxLength = field.maxLength || 80;
      input.autocomplete = 'off';
      input.required = field.required !== false;
      if (field.placeholder) input.placeholder = field.placeholder;
      label.append(input);
      if (field.hint) label.append(el('span', 'dialog-hint', field.hint));
      container.append(label);
    });
    const submit = async (event) => {
      event.preventDefault();
      const button = $('[data-dialog-submit]');
      button.disabled = true;
      $('[data-dialog-error]').textContent = '';
      try {
        const values = Object.fromEntries(new FormData(form));
        await onSubmit(values);
        dialog.close();
      } catch (error) {
        $('[data-dialog-error]').textContent = errorText(error);
      } finally {
        button.disabled = false;
      }
    };
    form.onsubmit = submit;
    dialog.showModal();
    container.querySelector('input')?.focus();
  }

  async function profileForUsername(username) {
    const normalized = username.trim();
    if (!/^[A-Za-z0-9_-]{3,24}$/.test(normalized)) {
      throw new Error('Enter a username using 3–24 letters, numbers, _ or -.');
    }
    const { data, error } = await client.rpc('search_slungus_profiles', { username_query: normalized });
    if (error) throw error;
    if (!data?.length) throw new Error(`No Slungus account named "${normalized}" was found.`);
    return data[0];
  }

  async function addFriend(username) {
    const target = await profileForUsername(username);
    if (target.id === state.user.id) throw new Error('You cannot add yourself.');
    if (state.friends.includes(target.id)) throw new Error(`${target.username} is already your friend.`);
    const existing = state.requests.find((request) => (
      (request.from_user === state.user.id && request.to_user === target.id)
      || (request.from_user === target.id && request.to_user === state.user.id)
    ));
    if (existing) {
      if (existing.status === 'pending') throw new Error('A friend request is already pending.');
      if (existing.status === 'accepted') throw new Error('You are already friends.');
      throw new Error('A declined request already exists for this user.');
    }
    const { error } = await client.from('slungus_friend_requests')
      .insert({ from_user: state.user.id, to_user: target.id });
    if (error) throw error;
    await loadFriendsAndRequests();
    toast(`Friend request sent to ${target.username}.`);
  }

  async function createGroup(name, usernames) {
    const normalized = name.trim();
    if (normalized.length < 1 || normalized.length > 80) throw new Error('Group names must be 1–80 characters.');
    const targets = usernames.trim() ? usernames.split(',').map((value) => value.trim()).filter(Boolean) : [];
    const invited = [];
    for (const username of targets) {
      const friend = await profileForUsername(username);
      if (!state.friends.includes(friend.id)) throw new Error(`${friend.username} is not your friend yet.`);
      if (!invited.some((user) => user.id === friend.id)) invited.push(friend);
    }
    const { data: roomId, error } = await client.rpc('create_slungus_group', {
      group_name: normalized,
      member_user_ids: invited.map((user) => user.id)
    });
    if (error) throw error;
    await loadRooms();
    const created = state.rooms.find((entry) => entry.id === roomId);
    if (created) await selectRoom(created);
  }

  async function createServer(name) {
    const normalized = name.trim();
    if (normalized.length < 1 || normalized.length > 80) throw new Error('Server names must be 1–80 characters.');
    const { data: roomId, error } = await client.rpc('create_slungus_server', { server_name: normalized });
    if (error) throw error;
    await loadRooms();
    const created = state.rooms.find((entry) => entry.id === roomId);
    if (created) await selectRoom(created);
  }

  function updateCallButton(text) {
    $('[data-call] span').textContent = text;
    $('[data-call]').disabled = !state.room || state.room.kind !== 'dm' || !state.roomChannelReady;
  }

  async function sendSignal(type, payload = {}) {
    if (!state.roomChannel) throw new Error('You are no longer connected to this room.');
    const result = await state.roomChannel.send({
      type: 'broadcast',
      event: 'voice-signal',
      payload: { type, from: state.user.id, name: state.username, ...payload }
    });
    if (result !== 'ok') throw new Error('Voice signaling is unavailable. Try again.');
  }

  async function createPeer(remoteId) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false
    });
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }]
    });
    state.call = {
      pc, stream, remoteId, remoteName: profileName(remoteId),
      signalingReady: false, pendingCandidates: []
    };
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      const candidate = event.candidate.toJSON();
      if (!state.call?.signalingReady) {
        state.call?.pendingCandidates.push(candidate);
      } else {
        sendSignal('candidate', { to: remoteId, candidate })
          .catch((error) => { console.warn('Could not send call candidate.', error); });
      }
    };
    pc.ontrack = (event) => {
      let audio = $('#remote-audio');
      if (!audio) {
        audio = el('audio');
        audio.id = 'remote-audio';
        audio.autoplay = true;
        audio.playsInline = true;
        document.body.append(audio);
      }
      audio.srcObject = event.streams[0] || new MediaStream([event.track]);
      audio.play().catch(() => toast('Tap the page to enable call audio.'));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') updateCallButton('End call');
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        toast('Call connection interrupted.');
      }
    };
    return pc;
  }

  async function flushCallCandidates() {
    if (!state.call) return;
    state.call.signalingReady = true;
    const candidates = state.call.pendingCandidates.splice(0);
    for (const candidate of candidates) await sendSignal('candidate', {
      to: state.call.remoteId, candidate
    });
  }

  function removeIncoming() {
    document.querySelector('.incoming-call')?.remove();
    state.incoming = null;
  }

  function endCall(notify = true) {
    const call = state.call;
    const incoming = state.incoming;
    removeIncoming();
    if (notify && call) sendSignal('hangup', { to: call.remoteId }).catch(() => {});
    else if (notify && incoming) sendSignal('decline', { to: incoming.from }).catch(() => {});
    if (call) {
      call.pc.ontrack = null;
      call.pc.onicecandidate = null;
      call.pc.close();
      call.stream.getTracks().forEach((track) => track.stop());
    }
    state.call = null;
    state.queuedCandidates = [];
    $('#remote-audio')?.remove();
    updateCallButton('Call');
  }

  function showIncoming(payload) {
    if (state.call || document.querySelector('.incoming-call')) return;
    state.incoming = payload;
    const banner = el('div', 'incoming-call');
    banner.append(el('strong', '', `${payload.name || 'A friend'} is calling`));
    const accept = el('button', '', 'Accept');
    const decline = el('button', '', 'Decline');
    decline.dataset.callReject = '';
    accept.onclick = async () => {
      banner.remove();
      state.incoming = null;
      try {
        const pc = await createPeer(payload.from);
        await pc.setRemoteDescription(payload.offer);
        for (const candidate of state.queuedCandidates.splice(0)) await pc.addIceCandidate(candidate);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSignal('answer', { to: payload.from, answer: pc.localDescription });
        await flushCallCandidates();
        updateCallButton('End call');
      } catch (error) {
        endCall(false);
        toast(error.message || 'Could not accept the call.');
        sendSignal('decline', { to: payload.from }).catch(() => {});
      }
    };
    decline.onclick = () => {
      banner.remove();
      state.incoming = null;
      sendSignal('decline', { to: payload.from }).catch(() => {});
    };
    banner.append(accept, decline);
    document.body.append(banner);
  }

  async function receiveSignal(payload) {
    if (!payload || payload.from === state.user.id || (payload.to && payload.to !== state.user.id)) return;
    if (payload.type === 'call-invite' && payload.offer?.type === 'offer') {
      if (state.call || document.querySelector('.incoming-call')) {
        await sendSignal('busy', { to: payload.from });
        return;
      }
      showIncoming(payload);
    } else if (payload.type === 'answer' && state.call?.remoteId === payload.from && payload.answer) {
      await state.call.pc.setRemoteDescription(payload.answer);
      for (const candidate of state.queuedCandidates.splice(0)) await state.call.pc.addIceCandidate(candidate);
      updateCallButton('End call');
    } else if (payload.type === 'candidate' && payload.candidate) {
      if (state.call?.remoteId === payload.from && state.call.pc.remoteDescription) {
        await state.call.pc.addIceCandidate(payload.candidate);
      } else if (document.querySelector('.incoming-call') && state.queuedCandidates.length < 32) {
        state.queuedCandidates.push(payload.candidate);
      }
    } else if (payload.type === 'hangup' || payload.type === 'decline' || payload.type === 'busy') {
      if (state.call?.remoteId === payload.from) {
        endCall(false);
        toast(payload.type === 'busy' ? 'That person is busy.' : 'Call ended.');
      }
      removeIncoming();
    }
  }

  async function startCall() {
    if (state.call) {
      endCall();
      return;
    }
    if (state.room?.kind !== 'dm') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      toast('Voice calling needs HTTPS and a supported browser.');
      return;
    }
    const remoteId = (state.roomMembers.get(state.room.id) || []).find((id) => id !== state.user.id);
    if (!remoteId) {
      toast('This direct message has no other member.');
      return;
    }
    try {
      const pc = await createPeer(remoteId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal('call-invite', { to: remoteId, offer: pc.localDescription });
      await flushCallCandidates();
      updateCallButton('Calling…');
    } catch (error) {
      endCall(false);
      toast(error.message || 'Could not start the call.');
    }
  }

  async function submitMessage(event) {
    event.preventDefault();
    const input = $('[data-message-input]');
    const body = input.value.trim();
    if (!body || !state.room) return;
    if (body.length > 2000) return;
    input.value = '';
    try {
      const { data, error } = await client.from('slungus_chat_messages')
        .insert({ room_id: state.room.id, sender_id: state.user.id, body })
        .select('id,room_id,sender_id,body,created_at').single();
      if (error) throw error;
      messageRow(data);
    } catch (error) {
      input.value = body;
      toast(errorText(error));
    }
  }

  function bindEvents() {
    $('[data-close]').addEventListener('click', closeChat);
    $('[data-dialog-cancel]').addEventListener('click', () => $('[data-dialog]').close());
    $('[data-add-friend]').addEventListener('click', () => showDialog('Add a friend', [
      { name: 'username', label: 'Their Slungus username', placeholder: 'Type an exact username', maxLength: 24 }
    ], 'Send request', ({ username }) => addFriend(username)));
    $('[data-welcome-add]').addEventListener('click', () => $('[data-add-friend]').click());
    $('[data-create-group]').addEventListener('click', () => showDialog('Create a group', [
      { name: 'name', label: 'Group name', placeholder: 'Weekend crew', maxLength: 80 },
      { name: 'usernames', label: 'Add friends (optional)', placeholder: 'alex, jordan', required: false, maxLength: 300, hint: 'Use usernames separated by commas. You can only add friends.' }
    ], 'Create group', ({ name, usernames }) => createGroup(name, usernames)));
    $('[data-create-server]').addEventListener('click', () => showDialog('Create a server', [
      { name: 'name', label: 'Server name', placeholder: 'My community', maxLength: 80 }
    ], 'Create server', ({ name }) => createServer(name)));
    $('[data-join-server]').addEventListener('click', () => showDialog('Join a server', [
      { name: 'code', label: 'Invite code', placeholder: 'Paste a server invite code', maxLength: 32 }
    ], 'Join server', async ({ code }) => {
      const { data: roomId, error } = await client.rpc('join_slungus_server', { code: code.trim() });
      if (error) throw error;
      await loadRooms();
      const room = state.rooms.find((entry) => entry.id === roomId);
      if (!room) throw new Error('Joined the server, but could not load it.');
      await selectRoom(room);
    }));
    $('[data-invite-copy]').addEventListener('click', async () => {
      if (!state.room?.invite_code) return;
      try {
        await navigator.clipboard.writeText(state.room.invite_code);
        toast(`Invite code copied: ${state.room.invite_code}`);
      } catch {
        toast(`Invite code: ${state.room.invite_code}`);
      }
    });
    $('[data-logout]').addEventListener('click', async () => {
      const { error } = await client.auth.signOut();
      if (error) toast(errorText(error));
      else location.href = '../index.html';
    });
    $('[data-message-form]').addEventListener('submit', submitMessage);
    $('[data-call]').addEventListener('click', startCall);
    $('[data-request-list]').addEventListener('click', async (event) => {
      const button = event.target.closest('[data-accept],[data-decline]');
      if (!button) return;
      const requestId = button.dataset.accept || button.dataset.decline;
      try {
        const { error } = await client.rpc('respond_slungus_friend_request', {
          request_id: requestId,
          should_accept: Boolean(button.dataset.accept)
        });
        if (error) throw error;
        await loadFriendsAndRequests();
        if (button.dataset.accept) await loadRooms();
      } catch (error) {
        toast(errorText(error));
      }
    });
    $('[data-friend-list]').addEventListener('click', async (event) => {
      const button = event.target.closest('[data-friend-id]');
      if (!button) return;
      try {
        await openFriendDm(button.dataset.friendId);
      } catch (error) {
        toast(errorText(error));
      }
    });
    document.querySelectorAll('[data-dm-list],[data-server-list],[data-server-room-list]').forEach((list) => {
      list.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-room-id]');
        if (!button) return;
        const room = state.rooms.find((entry) => entry.id === button.dataset.roomId);
        if (room) {
          try { await selectRoom(room); } catch (error) { toast(errorText(error)); }
        }
      });
    });
    $('[data-home]').addEventListener('click', async () => {
      endCall();
      await closeRoomChannel();
      state.room = null;
      renderRooms();
      showWelcome('Welcome to Slungus Chat', 'Pick a conversation to get started');
    });
    $('[data-sidebar-toggle]').addEventListener('click', () => {
      const app = document.querySelector('.app');
      app.dataset.showSidebar = app.dataset.showSidebar !== 'true';
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOverlay) closeChat();
    });
    window.addEventListener('pagehide', () => {
      endCall();
      if (state.roomChannel) client.removeChannel(state.roomChannel);
      if (state.friendChannel) client.removeChannel(state.friendChannel);
    });
  }

  async function start() {
    bindEvents();
    if (!client) {
      showWelcome('Chat is unavailable', 'Could not load the chat service. Please refresh.', 'Retry');
      $('[data-welcome-add]').onclick = () => location.reload();
      $('[data-add-friend]').disabled = true;
      $('[data-create-group]').disabled = true;
      $('[data-create-server]').disabled = true;
      $('[data-join-server]').disabled = true;
      return;
    }
    try {
      const { data: { session }, error } = await client.auth.getSession();
      if (error) throw error;
      if (!session?.user) {
        showWelcome('Sign in to use Slungus Chat', 'Create a Slungus account or sign in to add friends and join conversations.', 'Sign in');
        $('[data-welcome-add]').onclick = () => { location.href = '../index.html#account-area'; };
        $('[data-add-friend]').disabled = true;
        $('[data-create-group]').disabled = true;
        $('[data-create-server]').disabled = true;
        $('[data-join-server]').disabled = true;
        return;
      }
      state.user = session.user;
      const { data: profile, error: profileError } = await client.from('profiles')
        .select('username').eq('id', session.user.id).maybeSingle();
      if (profileError) throw profileError;
      state.username = profile?.username || session.user.user_metadata?.username || 'Slungus user';
      state.profiles.set(state.user.id, state.username);
      $('[data-profile-name]').textContent = state.username;
      $('[data-avatar]').textContent = avatar(state.username);
      $('[data-room-subtitle]').textContent = 'Loading friends and conversations…';
      await Promise.all([loadFriendsAndRequests(), loadRooms()]);
      subscribeToFriendChanges();
      if (!state.rooms.length) {
        showWelcome('Your Slungus Chat is ready', 'Find a friend by username, create a group, or start a server.');
      }
    } catch (error) {
      console.error('Could not initialize Slungus Chat.', error);
      showWelcome('Could not load Slungus Chat', errorText(error), 'Retry');
      $('[data-welcome-add]').onclick = () => location.reload();
    }
  }

  start();
})();
