// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const agent = (value: string) =>
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(value);
let standalone = false;
const load = async () => {
  vi.resetModules();
  const install = await import('./install');
  install.startWebApp();
  return install;
};
const offer = (outcome: 'accepted' | 'dismissed') => {
  const event = Object.assign(
    new Event('beforeinstallprompt', { cancelable: true }),
    {
      prompt: vi.fn(async () => undefined),
      userChoice: Promise.resolve({ outcome }),
    },
  );
  window.dispatchEvent(event);
  return event;
};

beforeEach(() => {
  vi.restoreAllMocks();
  standalone = false;
  delete (window as any).__TAURI_INTERNALS__;
  window.matchMedia = (() => ({
    matches: standalone,
    addEventListener: () => undefined,
  })) as any;
  agent('Mozilla/5.0 (Linux; Android 15) Chrome/140');
});

describe('tombol pasang web', () => {
  it('muncul setelah browser menawarkan, lalu hilang setelah terpasang', async () => {
    const install = await load();
    expect(install.installWay()).toBeNull();
    const event = offer('accepted');
    expect(event.defaultPrevented).toBe(true);
    expect(install.installWay()).toBe('siap');
    await install.installWeb();
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(install.installWay()).toBeNull();
    offer('accepted');
    expect(install.installWay()).toBeNull();
  });

  it('bisa ditawarkan lagi setelah ditolak', async () => {
    const install = await load();
    offer('dismissed');
    await install.installWeb();
    expect(install.installWay()).toBeNull();
    offer('dismissed');
    expect(install.installWay()).toBe('siap');
  });

  it('tidak pernah muncul di web yang sudah terpasang', async () => {
    standalone = true;
    const install = await load();
    offer('accepted');
    expect(install.installWay()).toBeNull();
  });

  it('tidak pernah muncul di aplikasi Android dan Windows', async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    const install = await load();
    offer('accepted');
    expect(install.installWay()).toBeNull();
  });

  it('memberi petunjuk di iPhone karena Safari tidak punya dialog pasang', async () => {
    agent('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/604');
    expect((await load()).installWay()).toBe('manual');
  });
});
