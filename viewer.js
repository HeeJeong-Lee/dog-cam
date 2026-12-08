// 뷰어(내 폰) 페이지: 카메라 영상을 받아 보여주고, 짖음 알림을 표시한다.

import { STORAGE_KEYS, HISTORY_LIMIT, RECONNECT_DELAY_MS } from './config.js';
import { parseMessage, isValidCamId, mergeHistory } from './protocol.js';
import { $, setStatus, formatTime, renderHistory, errorMessage } from './ui.js';

const ALERT_VISIBLE_MS = 6000;
const VIBRATE_PATTERN = [300, 120, 300];

const els = {
  pair: $('#pair'), pairForm: $('#pair-form'), pairInput: $('#pair-input'), watch: $('#watch'),
  video: $('#video'), overlay: $('#overlay'), status: $('#status'), unmute: $('#unmute'),
  fullscreen: $('#fullscreen'), notify: $('#notify'), changeCam: $('#change-cam'),
  alert: $('#alert'), history: $('#history'), historyEmpty: $('#history-empty'), error: $('#error'),
};

const app = {
  target: null, peer: null, conn: null, connected: false, reconnectTimer: null,
  history: [], audioCtx: null, swRegistration: null, alertTimer: null,
};

// ---------- 연결 ----------

function startPeer() {
  const peer = new window.Peer();
  app.peer = peer;
  setStatus(els.status, '서버에 연결 중…', 'wait');

  peer.on('open', connectToCam);
  peer.on('call', (call) => {
    call.answer(); // 보기만 하므로 내 영상은 보내지 않음
    call.on('stream', showStream);
    call.on('close', () => onLost('카메라 연결이 끊겼어요. 다시 연결 중…'));
  });
  peer.on('disconnected', () => scheduleReconnect());
  peer.on('error', (error) => {
    if (error.type === 'peer-unavailable') {
      onLost('카메라가 꺼져 있어요. 노트10에서 카메라 화면이 켜져 있는지 확인해 주세요. 다시 시도 중…');
      return;
    }
    onLost(`연결 오류(${error.type}). 다시 시도 중…`);
  });
}

function connectToCam() {
  if (app.conn) app.conn.close();
  setStatus(els.status, '카메라에 연결 중…', 'wait');
  const conn = app.peer.connect(app.target, { reliable: true });
  app.conn = conn;
  conn.on('open', () => {
    app.connected = true;
    setStatus(els.status, '실시간', 'ok');
  });
  conn.on('data', handleMessage);
  conn.on('close', () => { if (app.conn === conn) onLost('카메라 연결이 끊겼어요. 다시 연결 중…'); });
}

function onLost(text) {
  app.connected = false;
  setStatus(els.status, '연결 끊김', 'error');
  els.overlay.textContent = text;
  els.overlay.hidden = false;
  scheduleReconnect();
}

function scheduleReconnect(delay = RECONNECT_DELAY_MS) {
  if (app.reconnectTimer) return;
  app.reconnectTimer = setTimeout(() => {
    app.reconnectTimer = null;
    if (!app.peer || app.peer.destroyed) return startPeer();
    if (app.peer.disconnected) return app.peer.reconnect(); // 다시 열리면 'open'에서 connectToCam
    return connectToCam();
  }, delay);
}

function showStream(stream) {
  els.video.srcObject = stream;
  els.overlay.hidden = true;
  els.video.play().catch(() => { /* 자동재생 제한 — 소리 끈 상태라 보통 재생됨 */ });
}

// ---------- 메시지·알림 ----------

function handleMessage(raw) {
  const msg = parseMessage(raw);
  if (!msg) return; // 형식이 이상한 데이터는 무시
  if (msg.type === 'hello') {
    app.history = mergeHistory(app.history, msg.history, HISTORY_LIMIT);
  } else if (msg.type === 'bark') {
    app.history = mergeHistory(app.history, [msg], HISTORY_LIMIT);
    alertBark(msg);
  }
  renderHistory(els.history, els.historyEmpty, app.history);
}

function alertBark(event) {
  els.alert.textContent = `🐶 짖음 감지! ${formatTime(event.at)}`;
  els.alert.hidden = false;
  clearTimeout(app.alertTimer);
  app.alertTimer = setTimeout(() => { els.alert.hidden = true; }, ALERT_VISIBLE_MS);

  if (navigator.vibrate) navigator.vibrate(VIBRATE_PATTERN);
  beep();
  if (document.visibilityState === 'hidden') showSystemNotification(event);
}

function beep() {
  const ctx = app.audioCtx;
  if (!ctx) return; // 사용자가 화면을 한 번 눌러야 소리를 낼 수 있음
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.2, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.4);
}

async function showSystemNotification(event) {
  if (!app.swRegistration || Notification.permission !== 'granted') return;
  try {
    await app.swRegistration.showNotification('🐶 짖음 감지!', {
      body: `${formatTime(event.at)} · 소리 ${event.db} dB`,
      tag: 'bark', renotify: true, vibrate: VIBRATE_PATTERN,
      ...(event.image ? { image: event.image } : {}),
    });
  } catch (error) {
    showError(`알림을 띄우지 못했습니다: ${errorMessage(error)}`);
  }
}

async function setupNotifications() {
  if (!('serviceWorker' in navigator) || !('Notification' in window)) {
    els.notify.hidden = true;
    return;
  }
  try {
    app.swRegistration = await navigator.serviceWorker.register('sw.js');
  } catch (error) {
    els.notify.hidden = true;
    showError(`알림 기능을 준비하지 못했습니다: ${errorMessage(error)}`);
    return;
  }
  updateNotifyButton();
}

function updateNotifyButton() {
  const p = Notification.permission;
  els.notify.textContent = p === 'granted' ? '🔔 알림 켜짐' : p === 'denied' ? '🔕 알림 차단됨' : '🔔 알림 허용';
  els.notify.disabled = p !== 'default';
}

// ---------- 버튼 ----------

function unlockAudio() {
  if (!app.audioCtx) app.audioCtx = new AudioContext();
  if (app.audioCtx.state === 'suspended') app.audioCtx.resume();
}

function toggleSound() {
  unlockAudio();
  els.video.muted = !els.video.muted;
  els.unmute.textContent = els.video.muted ? '🔇 소리 켜기' : '🔊 소리 끄기';
}

function toggleFullscreen() {
  const wrap = els.video.parentElement;
  if (document.fullscreenElement) return document.exitFullscreen();
  return wrap.requestFullscreen?.().catch(() => showError('전체화면을 지원하지 않는 브라우저입니다.'));
}

function showError(text) {
  els.error.textContent = text;
  els.error.hidden = !text;
}

function showPair() {
  els.watch.hidden = true;
  els.pair.hidden = false;
}

function startWatching(camId) {
  app.target = camId;
  localStorage.setItem(STORAGE_KEYS.viewerTarget, camId);
  els.pair.hidden = true;
  els.watch.hidden = false;
  startPeer();
}

function readTarget() {
  const fromUrl = new URLSearchParams(location.search).get('id');
  if (isValidCamId(fromUrl)) return fromUrl;
  const saved = localStorage.getItem(STORAGE_KEYS.viewerTarget);
  return isValidCamId(saved) ? saved : null;
}

function init() {
  $('#boot').hidden = true; // 앱 파일이 정상적으로 로드됨
  if (!window.Peer) {
    showError('연결 라이브러리(PeerJS)를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.');
    return;
  }
  els.pairForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = els.pairInput.value.trim().toLowerCase();
    if (!isValidCamId(value)) return showError('주소 형식이 맞지 않습니다. dogcam-으로 시작하는 값을 그대로 넣어 주세요.');
    showError('');
    return startWatching(value);
  });
  els.unmute.addEventListener('click', toggleSound);
  els.fullscreen.addEventListener('click', toggleFullscreen);
  els.notify.addEventListener('click', async () => {
    unlockAudio();
    await Notification.requestPermission();
    updateNotifyButton();
  });
  els.changeCam.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEYS.viewerTarget);
    location.href = 'viewer.html';
  });
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && app.target && !app.connected) scheduleReconnect(0);
  });

  setupNotifications();
  renderHistory(els.history, els.historyEmpty, app.history);
  const target = readTarget();
  if (target) startWatching(target);
  else showPair();
}

init();
