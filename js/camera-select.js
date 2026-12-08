// 카메라(렌즈) 목록 정리·선택 — 브라우저 API 없이 순수 함수로만 구성 (테스트 가능)
// 안드로이드 크롬은 갤럭시의 후면 렌즈(기본·광각·망원)를 별도 카메라로 보여주는 경우가 많다.

/**
 * @typedef {{ deviceId: string, name: string }} CameraOption
 */

function facingOf(label) {
  const text = (label || '').toLowerCase();
  if (text.includes('back') || text.includes('rear') || text.includes('environment')) return 'back';
  if (text.includes('front') || text.includes('user')) return 'front';
  return 'unknown';
}

const FACING_NAMES = Object.freeze({ back: '후면', front: '전면', unknown: '카메라' });

/**
 * enumerateDevices 결과에서 카메라만 골라 사람이 읽을 이름을 붙인다.
 * @param {Array<{ kind: string, deviceId: string, label?: string }>} devices
 * @returns {CameraOption[]}
 */
export function describeCameras(devices) {
  const counts = { back: 0, front: 0, unknown: 0 };
  return (devices || [])
    .filter((d) => d && d.kind === 'videoinput' && d.deviceId)
    .map((d) => {
      const facing = facingOf(d.label);
      counts[facing] += 1;
      return Object.freeze({ deviceId: d.deviceId, name: `${FACING_NAMES[facing]} ${counts[facing]}` });
    });
}

/** 현재 카메라 다음 순서의 카메라 (마지막이면 처음으로) */
export function nextCamera(cameras, currentId) {
  if (!cameras || cameras.length === 0) return null;
  const index = cameras.findIndex((c) => c.deviceId === currentId);
  return cameras[(index + 1) % cameras.length];
}

/** 화면 표시용: "후면 2 (3/4)" */
export function cameraLabel(cameras, currentId) {
  const index = (cameras || []).findIndex((c) => c.deviceId === currentId);
  if (index < 0) return '카메라';
  return `${cameras[index].name} (${index + 1}/${cameras.length})`;
}
