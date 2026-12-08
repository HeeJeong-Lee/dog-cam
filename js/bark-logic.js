// 짖음 판단 로직 (브라우저 API 없이 순수 함수로만 구성 → 테스트 가능)

import { METER_MIN_DB, METER_MAX_DB } from './config.js';

/** 오디오 샘플 배열의 RMS 값을 dB로 변환 */
export function rmsToDb(samples) {
  if (!samples || samples.length === 0) return -Infinity;
  let sum = 0;
  for (const s of samples) sum += s * s;
  const rms = Math.sqrt(sum / samples.length);
  return rms > 0 ? 20 * Math.log10(rms) : -Infinity;
}

/** 민감도(1~100)를 기준 dB로 변환: 100 → -60dB(아주 예민), 1 → -10dB(아주 둔감) */
export function sensitivityToThresholdDb(sensitivity) {
  const clamped = Math.min(100, Math.max(1, Number(sensitivity) || 1));
  return -10 - ((clamped - 1) / 99) * 50;
}

/** dB 값을 미터 표시용 0~1 비율로 변환 */
export function dbToRatio(db) {
  if (!Number.isFinite(db)) return 0;
  const ratio = (db - METER_MIN_DB) / (METER_MAX_DB - METER_MIN_DB);
  return Math.min(1, Math.max(0, ratio));
}

export function createBarkState() {
  return Object.freeze({ loudSince: null, lastBarkAt: -Infinity });
}

/**
 * 현재 소리 크기로 짖음 여부를 판단한다. 기존 state는 바꾸지 않고 새 state를 돌려준다.
 * @returns {{ state: object, bark: boolean }}
 */
export function evaluateLevel(state, { db, now, thresholdDb, minDurationMs, cooldownMs }) {
  if (!(db >= thresholdDb)) {
    return { state: Object.freeze({ ...state, loudSince: null }), bark: false };
  }
  const loudSince = state.loudSince ?? now;
  const longEnough = now - loudSince >= minDurationMs;
  const cooledDown = now - state.lastBarkAt >= cooldownMs;
  if (longEnough && cooledDown) {
    return { state: Object.freeze({ loudSince, lastBarkAt: now }), bark: true };
  }
  return { state: Object.freeze({ ...state, loudSince }), bark: false };
}
