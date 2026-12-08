// 마이크 소리를 계속 측정해서 짖음을 감지한다 (브라우저 Web Audio API 사용)

import { SAMPLE_INTERVAL_MS, HIGHPASS_HZ } from './config.js';
import { rmsToDb, createBarkState, evaluateLevel } from './bark-logic.js';

/**
 * @param {MediaStream} stream 마이크 트랙이 있는 스트림
 * @param {{ getSettings: () => { thresholdDb: number, minDurationMs: number, cooldownMs: number },
 *           onLevel: (db: number) => void, onBark: (db: number) => void }} handlers
 * @returns {{ stop: () => void }}
 */
export function startBarkDetector(stream, { getSettings, onLevel, onBark }) {
  const track = stream.getAudioTracks()[0];
  if (!track) throw new Error('마이크를 찾을 수 없어 짖음 감지를 시작할 수 없습니다.');

  const ctx = new AudioContext();
  const source = ctx.createMediaStreamSource(new MediaStream([track]));
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = HIGHPASS_HZ;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(highpass).connect(analyser);

  const buffer = new Float32Array(analyser.fftSize);
  let state = createBarkState();

  const timer = setInterval(() => {
    if (ctx.state === 'suspended') ctx.resume();
    analyser.getFloatTimeDomainData(buffer);
    const db = rmsToDb(buffer);
    const result = evaluateLevel(state, { db, now: performance.now(), ...getSettings() });
    state = result.state;
    onLevel(db);
    if (result.bark) onBark(db);
  }, SAMPLE_INTERVAL_MS);

  return {
    stop() {
      clearInterval(timer);
      source.disconnect();
      ctx.close();
    },
  };
}
