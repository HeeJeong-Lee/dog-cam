import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeCameras, nextCamera, cameraLabel } from '../js/camera-select.js';

const SAMSUNG_LIKE = [
  { kind: 'audioinput', deviceId: 'mic', label: 'Mic' },
  { kind: 'videoinput', deviceId: 'a', label: 'camera2 1, facing front' },
  { kind: 'videoinput', deviceId: 'b', label: 'camera2 0, facing back' },
  { kind: 'videoinput', deviceId: 'c', label: 'camera2 2, facing back' },
  { kind: 'videoinput', deviceId: 'd', label: 'camera2 3, facing back' },
];

test('describeCameras: 카메라만 골라 전면/후면 번호를 붙임', () => {
  assert.deepEqual(describeCameras(SAMSUNG_LIKE).map((c) => [c.deviceId, c.name]), [
    ['a', '전면 1'], ['b', '후면 1'], ['c', '후면 2'], ['d', '후면 3'],
  ]);
});

test('describeCameras: 라벨이 없거나 빈 입력도 처리', () => {
  assert.deepEqual(describeCameras([{ kind: 'videoinput', deviceId: 'x', label: '' }]).map((c) => c.name), ['카메라 1']);
  assert.deepEqual(describeCameras(null), []);
  assert.deepEqual(describeCameras([{ kind: 'videoinput', deviceId: '' }]), []);
});

test('nextCamera: 순서대로 돌고 마지막 다음은 처음', () => {
  const cams = describeCameras(SAMSUNG_LIKE);
  assert.equal(nextCamera(cams, 'b').deviceId, 'c');
  assert.equal(nextCamera(cams, 'd').deviceId, 'a');
  assert.equal(nextCamera(cams, 'unknown').deviceId, 'a');
  assert.equal(nextCamera([], 'a'), null);
});

test('cameraLabel: 이름과 순번 표시', () => {
  const cams = describeCameras(SAMSUNG_LIKE);
  assert.equal(cameraLabel(cams, 'c'), '후면 2 (3/4)');
  assert.equal(cameraLabel(cams, 'zzz'), '카메라');
});
