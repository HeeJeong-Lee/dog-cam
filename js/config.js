// 앱 전체에서 쓰는 설정값

export const PEER_ID_PREFIX = 'dogcam-';
export const ID_LENGTH = 12;
export const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export const STORAGE_KEYS = Object.freeze({
  camId: 'dogcam.camId',
  sensitivity: 'dogcam.sensitivity',
  viewerTarget: 'dogcam.viewerTarget',
  cameraId: 'dogcam.cameraId', // 사용자가 고른 렌즈 (광각 등)
});

// 짖음 감지 기본값
export const BARK_DEFAULTS = Object.freeze({
  sensitivity: 50, // 1~100, 높을수록 작은 소리에도 반응
  minDurationMs: 120, // 이 시간 이상 큰 소리가 이어져야 짖음으로 판단
  cooldownMs: 8000, // 한 번 감지 후 다음 감지까지 최소 간격
});

export const SAMPLE_INTERVAL_MS = 50;
export const HIGHPASS_HZ = 300; // 냉장고·차 소리 같은 저음 제거
export const METER_MIN_DB = -70;
export const METER_MAX_DB = 0;

export const SNAPSHOT_WIDTH = 480;
export const SNAPSHOT_QUALITY = 0.6;
export const HISTORY_LIMIT = 20;
export const HELLO_HISTORY_LIMIT = 10;

export const RECONNECT_DELAY_MS = 3000;
export const VIDEO_CONSTRAINTS = Object.freeze({ width: { ideal: 1280 }, height: { ideal: 720 } });
