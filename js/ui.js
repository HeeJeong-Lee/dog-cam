// 두 페이지가 같이 쓰는 화면 도우미

/** @param {string} selector @returns {HTMLElement} */
export function $(selector) {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`화면 요소를 찾을 수 없습니다: ${selector}`);
  return el;
}

/** @param {'ok' | 'wait' | 'error'} kind */
export function setStatus(el, text, kind = 'wait') {
  el.textContent = text;
  el.dataset.kind = kind;
}

export function formatTime(ts) {
  return new Date(ts).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatDate(ts) {
  return new Date(ts).toLocaleString('ko-KR', {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

/** 짖음 기록 한 줄을 만든다 (데이터는 textContent로만 넣어 HTML 주입을 막는다) */
export function renderHistoryItem(event) {
  const li = document.createElement('li');
  li.className = 'history-item';
  if (event.image) {
    const img = document.createElement('img');
    img.src = event.image;
    img.alt = '짖음 감지 순간';
    img.loading = 'lazy';
    li.append(img);
  }
  const text = document.createElement('div');
  const time = document.createElement('strong');
  time.textContent = formatDate(event.at);
  const level = document.createElement('span');
  level.textContent = `소리 ${event.db} dB`;
  text.append(time, level);
  li.append(text);
  return li;
}

export function renderHistory(listEl, emptyEl, history) {
  listEl.replaceChildren(...history.map(renderHistoryItem));
  emptyEl.hidden = history.length > 0;
}

export function errorMessage(error) {
  if (error instanceof Error) return error.message;
  return String(error);
}

/** 카메라·마이크 권한 오류를 사람이 읽을 수 있는 문장으로 */
export function mediaErrorMessage(error) {
  const name = error && error.name;
  if (name === 'NotAllowedError') return '카메라/마이크 권한이 거부되었습니다. 브라우저 설정에서 허용해 주세요.';
  if (name === 'NotFoundError') return '카메라 또는 마이크를 찾을 수 없습니다.';
  if (name === 'NotReadableError') return '다른 앱이 카메라를 사용 중입니다. 다른 앱을 종료해 주세요.';
  if (!window.isSecureContext) return 'HTTPS 주소에서만 카메라를 쓸 수 있습니다.';
  return `카메라를 켤 수 없습니다: ${errorMessage(error)}`;
}
