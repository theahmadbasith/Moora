import { beforeEach, expect, it, vi } from 'vitest';
import { deviceCode, setQueueLetter } from './device-code';

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => saved.set(k, v),
  });
});
it('kode perangkat tetap dan selalu diawali huruf', () => {
  localStorage.setItem('moora_device_code', '4F2A');
  const code = deviceCode();
  expect(code).toMatch(/^[A-HJ-NP-VX-Z][0-9A-F]{3}$/);
  expect(deviceCode()).toBe(code);
  setQueueLetter('K');
  expect(deviceCode()[0]).toBe('K');
});
