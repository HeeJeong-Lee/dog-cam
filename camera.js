// 카메라(노트10) 페이지: 영상·소리를 뷰어에게 보내고, 짖음을 감지해서 알린다.

import {
  PEER_ID_PREFIX, ID_LENGTH, ID_ALPHABET, STORAGE_KEYS, BARK_DEFAULTS, SNAPSHOT_WIDTH,
  SNAPSHOT_QUALITY, HISTORY_LIMIT, HELLO_HISTORY_LIMIT, RECONNECT_DELAY_MS, VIDEO_CONSTRAINTS,
} from './config.js';
import { sensitivityToThresholdDb, dbToRatio } from './bark-logic.js';
import { startBarkDetector } from './bark-detector.js';
import { makeBarkEvent, makeHello } from './protocol.js';
import { $, setStatus, formatTime, renderHistory, mediaErrorMessage, errorMessage } from './ui.js';

const els = {
  start: $('#start'), setup: $('#setup'), live: $('#live'), preview: $('#preview'),
  status: $('#status'), viewers: $('#viewers'), link: $('#viewer-link'), copy: $('#copy-link'),
  share: $('#share-link'), newId: $('#new-id'), flip: $('#flip'), dim: $('#dim'), dimmer: $('#dimmer'),
  sensitivity: $('#sensitivity'), sensitivityValue: $('#sensitivity-value'),
  meter: $('#meter-fill'), threshold: $('#meter-threshold'), lastBark: $('#last-bark'),
  history: $('#history'), historyEmpty: $('#history-empty'), error: $('#error'),
};

const app = {
  stream: null, peer: null, camId: null, facingMode: 'environment',
  viewers: new Map(), history: [], wakeLock: null,
  sensitivity: Number(localStorage.getItem(STORAGE_KEYS.sensitivity)) || BARK_DEFAULTS.sensitivity,
};

// ---------- 카메라 주소(ID) ----------

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH));
  return PEER_ID_PREFIX + Array.from(bytes, (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('');
}

function getOrCreateCamId() {
  const saved = localStorage.getItem(STORAGE_KEYS.camId);
  if (saved) return saved;
  const id = randomId();
  localStorage.setItem(STORAGE_KEYS.camId, id);
  return id;
}

function viewerUrl(camId) {
  const url = new URL('viewer.html', location.href);
  url.searchParams.set('id', camId);
  return url.toString();
}

// ---------- 카메라·마이크 ----------

async function openMedia(facingMode) {
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode, ...VIDEO_CONSTRAINTS },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
}

async function flipCamera() {
  const nextMode = app.facingMode === 'environment' ? 'user' : 'environment';
  try {
    const videoOnly = await navigator.mediaDevices.getUserMedia({ video: { facingMode: nextMode, ...VIDEO_CONSTRAINTS } });
    const newTrack = videoOnly.getVideoTracks()[0];
    app.stream.getVideoTracks().forEach((t) => t.stop());
    app.stream = new MediaStream([newTrack, ...app.stream.getAudioTracks()]);
    app.facingMode = nextMode;
    els.preview.srcObject = app.stream;
    for (const { call } of app.viewers.values()) replaceVideoTrack(call, newTrack);
  } catch (error) {
    showError(mediaErrorMessage(error));
  }
}

function replaceVideoTrack(call, track) {
  const sender = call?.peerConnection?.getSenders().find((s) => s.track && s.track.kind === 'video');
  if (sender) sender.replaceTrack(track);
}

function takeSnapshot() {
  const video = els.preview;
  if (!video.videoWidth) return null;
  const canvas = document.createElement('canvas');
  canvas.width = SNAPSHOT_WIDTH;
  canvas.height = Math.round((video.videoHeight / video.videoWidth) * SNAPSHOT_WIDTH);
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', SNAPSHOT_QUALITY);
}

// ---------- 화면 꺼짐 방지 ----------

async function keepScreenOn() {
  if (!('wakeLock' in navigator)) return;
  try {
    app.wakeLock = await navigator.wakeLock.request('screen');
  } catch (error) {
    showError(`화면 꺼짐 방지를 켜지 못했습니다: ${errorMessage(error)}`);
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && app.stream) keepScreenOn();
});

// ---------- 뷰어 연결 (PeerJS) ----------

function connectPeer() {
  const peer = new window.Peer(app.camId);
  app.peer = peer;
  setStatus(els.status, '서버에 연결 중…', 'wait');

  peer.on('open', () => setStatus(els.status, '대기 중 · 뷰어 접속을 기다리고 있어요', 'ok'));
  peer.on('connection', handleViewer);
  peer.on('disconnected', () => {
    setStatus(els.status, '서버 연결이 끊겨 다시 연결 중…', 'wait');
    setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, RECONNECT_DELAY_MS);
  });
  peer.on('error', (error) => {
    if (error.type === 'unavailable-id') {
      // 새로고침 직후엔 이전 연결이 서버에 남아 있을 수 있다 → 잠시 후 재시도
      setStatus(els.status, '이전 연결 정리 중… 잠시만 기다려 주세요', 'wait');
      peer.destroy();
      setTimeout(connectPeer, RECONNECT_DELAY_MS);
      return;
    }
    if (error.type === 'peer-unavailable') return; // 뷰어가 이미 떠난 경우
    setStatus(els.status, `연결 오류: ${error.type}`, 'error');
  });
}

function handleViewer(conn) {
  conn.on('open', () => {
    removeViewer(conn.peer); // 같은 뷰어가 다시 접속한 경우 이전 연결 정리
    const call = app.peer.call(conn.peer, app.stream);
    call.on('close', () => removeViewer(conn.peer, conn));
    app.viewers.set(conn.peer, { conn, call });
    conn.send(makeHello(app.history.slice(0, HELLO_HISTORY_LIMIT)));
    updateViewerCount();
  });
  conn.on('close', () => removeViewer(conn.peer, conn));
  conn.on('error', () => removeViewer(conn.peer, conn));
}

/** @param {string} peerId @param {object} [onlyConn] 지정하면 그 연결일 때만 정리 (재접속한 새 연결 보호) */
function removeViewer(peerId, onlyConn) {
  const viewer = app.viewers.get(peerId);
  if (!viewer) return;
  if (onlyConn && viewer.conn !== onlyConn) return;
  app.viewers.delete(peerId);
  viewer.call?.close();
  viewer.conn?.close();
  updateViewerCount();
}

function updateViewerCount() {
  const n = app.viewers.size;
  els.viewers.textContent = n > 0 ? `👀 보는 중 ${n}명` : '보는 사람 없음';
}

function broadcast(message) {
  for (const { conn } of app.viewers.values()) {
    if (conn.open) conn.send(message);
  }
}

// ---------- 짖음 감지 ----------

function barkSettings() {
  return {
    thresholdDb: sensitivityToThresholdDb(app.sensitivity),
    minDurationMs: BARK_DEFAULTS.minDurationMs,
    cooldownMs: BARK_DEFAULTS.cooldownMs,
  };
}

function onLevel(db) {
  els.meter.style.transform = `scaleX(${dbToRatio(db)})`;
}

function onBark(db) {
  const event = makeBarkEvent({ at: Date.now(), db, image: takeSnapshot() });
  app.history = [event, ...app.history].slice(0, HISTORY_LIMIT);
  els.lastBark.textContent = `마지막 짖음: ${formatTime(event.at)}`;
  renderHistory(els.history, els.historyEmpty, app.history);
  broadcast(event);
}

function applySensitivity(value) {
  app.sensitivity = Number(value);
  localStorage.setItem(STORAGE_KEYS.sensitivity, String(app.sensitivity));
  els.sensitivity.value = String(app.sensitivity);
  els.sensitivityValue.textContent = String(app.sensitivity);
  els.threshold.style.left = `${dbToRatio(sensitivityToThresholdDb(app.sensitivity)) * 100}%`;
}

// ---------- 시작·버튼 ----------

function showError(text) {
  els.error.textContent = text;
  els.error.hidden = !text;
}

const START_LABEL = '카메라 시작';
const WAITING_LABEL = '카메라 켜는 중… 권한 요청 창에서 [허용]을 눌러 주세요';

async function start() {
  showError('');
  els.start.disabled = true;
  els.start.textContent = WAITING_LABEL;
  try {
    app.stream = await openMedia(app.facingMode);
  } catch (error) {
    showError(mediaErrorMessage(error));
    els.start.disabled = false;
    els.start.textContent = START_LABEL;
    return;
  }
  els.preview.srcObject = app.stream;
  els.setup.hidden = true;
  els.live.hidden = false;
  try {
    startBarkDetector(app.stream, { getSettings: barkSettings, onLevel, onBark });
  } catch (error) {
    showError(errorMessage(error));
  }
  keepScreenOn();
  connectPeer();
}

function showLink() {
  els.link.textContent = viewerUrl(app.camId);
}

function regenerateId() {
  const ok = confirm('새 주소를 만들면 기존 뷰어 링크로는 더 이상 볼 수 없습니다. 계속할까요?');
  if (!ok) return;
  app.camId = randomId();
  localStorage.setItem(STORAGE_KEYS.camId, app.camId);
  showLink();
  if (app.peer) {
    app.viewers.forEach((_, id) => removeViewer(id));
    app.peer.destroy();
    connectPeer();
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(viewerUrl(app.camId));
    els.copy.textContent = '복사됨 ✓';
    setTimeout(() => { els.copy.textContent = '링크 복사'; }, 2000);
  } catch {
    showError('복사하지 못했습니다. 링크를 길게 눌러 직접 복사해 주세요.');
  }
}

async function shareLink() {
  if (!navigator.share) return copyLink();
  try {
    await navigator.share({ title: '우리 강아지 캠', url: viewerUrl(app.camId) });
  } catch {
    // 사용자가 공유 창을 닫은 경우 — 할 일 없음
  }
}

function init() {
  $('#boot').hidden = true; // 앱 파일이 정상적으로 로드됨
  if (!navigator.mediaDevices?.getUserMedia) {
    showError(window.isSecureContext
      ? '이 브라우저에서는 카메라를 쓸 수 없습니다. 카톡 안에서 열었다면 오른쪽 위 메뉴 → "다른 브라우저로 열기"로 크롬에서 열어 주세요.'
      : 'https:// 로 시작하는 주소로 접속해야 카메라를 쓸 수 있습니다.');
    return;
  }
  if (!window.Peer) {
    showError('연결 라이브러리(PeerJS)를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.');
    return;
  }
  els.start.disabled = false;
  app.camId = getOrCreateCamId();
  showLink();
  applySensitivity(app.sensitivity);
  updateViewerCount();
  renderHistory(els.history, els.historyEmpty, app.history);

  els.start.addEventListener('click', start);
  els.flip.addEventListener('click', flipCamera);
  els.copy.addEventListener('click', copyLink);
  els.share.addEventListener('click', shareLink);
  els.newId.addEventListener('click', regenerateId);
  els.sensitivity.addEventListener('input', (e) => applySensitivity(e.target.value));
  els.dim.addEventListener('click', () => { els.dimmer.hidden = false; });
  els.dimmer.addEventListener('click', () => { els.dimmer.hidden = true; });
}

init();
