// 카메라 ↔ 뷰어 사이에 주고받는 메시지 형식과 검증 (상대 기기에서 온 데이터는 믿지 않고 검사한다)

import { PEER_ID_PREFIX, ID_LENGTH, ID_ALPHABET } from './config.js';

const IMAGE_PREFIX = 'data:image/jpeg;base64,';
const CAM_ID_PATTERN = new RegExp(`^${PEER_ID_PREFIX}[${ID_ALPHABET}]{${ID_LENGTH}}$`);

/** 카메라 주소 형식 검사 (주소창·입력칸에서 온 값은 믿지 않는다) */
export function isValidCamId(value) {
  return typeof value === 'string' && CAM_ID_PATTERN.test(value);
}

/** 기록 합치기: 같은 시각 중복 제거, 최신순 정렬, 최대 개수 제한 */
export function mergeHistory(current, incoming, limit) {
  const byTime = new Map([...current, ...incoming].map((e) => [e.at, e]));
  return [...byTime.values()].sort((a, b) => b.at - a.at).slice(0, limit);
}
const MAX_IMAGE_LENGTH = 400_000;

/**
 * @typedef {{ type: 'bark', at: number, db: number, image: string | null }} BarkEvent
 * @typedef {{ type: 'hello', history: BarkEvent[] }} HelloMessage
 */

/** @returns {BarkEvent} */
export function makeBarkEvent({ at, db, image }) {
  return Object.freeze({ type: 'bark', at, db: Math.round(db), image: image ?? null });
}

/** @returns {HelloMessage} */
export function makeHello(history) {
  return Object.freeze({ type: 'hello', history: [...history] });
}

function isValidImage(image) {
  return image === null
    || (typeof image === 'string' && image.startsWith(IMAGE_PREFIX) && image.length <= MAX_IMAGE_LENGTH);
}

/** @returns {BarkEvent | null} */
function parseBark(raw) {
  if (!raw || raw.type !== 'bark') return null;
  if (!Number.isFinite(raw.at) || !Number.isFinite(raw.db)) return null;
  if (!isValidImage(raw.image ?? null)) return null;
  return makeBarkEvent({ at: raw.at, db: raw.db, image: raw.image ?? null });
}

/** 받은 데이터를 검사해서 올바른 메시지만 돌려준다. 잘못된 형식이면 null. */
export function parseMessage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type === 'bark') return parseBark(raw);
  if (raw.type === 'hello' && Array.isArray(raw.history)) {
    return makeHello(raw.history.map(parseBark).filter(Boolean));
  }
  return null;
}
