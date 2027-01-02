import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog, DialogContent, DialogTitle } from './dialog';
import { splitClasses } from './modal-frame';
import { shouldClose } from './modal-motion';

describe('pembagian kelas modal', () => {
  it('menaruh ukuran di bingkai dan susunan di isi', () => {
    const { frame, body } = splitClasses(
      'flex h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:h-fit sm:max-w-3xl',
    );
    expect(frame.split(' ')).toEqual(['h-[92dvh]', 'sm:h-fit', 'sm:max-w-3xl']);
    for (const name of ['flex', 'flex-col', 'gap-0', 'p-0'])
      expect(body.split(' ')).toContain(name);
  });

  it('tidak menambah ruang kosong di bawah modal yang mengatur jaraknya sendiri', () => {
    expect(splitClasses('p-0').body).not.toContain('1.25rem');
    expect(splitClasses('max-w-md').body).toContain('1.25rem');
  });

  it('membaca varian bertitik dua di dalam kurung siku', () => {
    expect(splitClasses('data-[side=top]:max-w-sm').frame).toBe(
      'data-[side=top]:max-w-sm',
    );
    expect(splitClasses('[&>*:last-child]:mt-2').body).toContain(
      '[&>*:last-child]:mt-2',
    );
  });
});

describe('keputusan menutup lembar', () => {
  it('mengabaikan gerakan kecil', () => {
    expect(shouldClose(8, 5, 600)).toBe(false);
  });
  it('menutup bila digeser cukup jauh walau pelan', () => {
    expect(shouldClose(120, 2000, 600)).toBe(true);
    expect(shouldClose(70, 2000, 600)).toBe(false);
  });
  it('menutup bila dijentik cepat walau dekat', () => {
    expect(shouldClose(60, 60, 600)).toBe(true);
  });
  it('memakai sepertiga tinggi untuk lembar pendek', () => {
    expect(shouldClose(70, 2000, 180)).toBe(true);
  });
});

describe('menggeser modal di ponsel', () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const touch = (target: Element, type: string, y: number) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    const point = { clientX: 50, clientY: y };
    Object.assign(event, {
      touches: type === 'touchend' ? [] : [point],
      changedTouches: [point],
    });
    target.dispatchEvent(event);
  };
  const show = (onOpenChange: (open: boolean) => void) =>
    act(() =>
      root.render(
        <Dialog open onOpenChange={onOpenChange}>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Uji</DialogTitle>
          </DialogContent>
        </Dialog>,
      ),
    );
  const drag = (distance: number) => {
    const handle = document.querySelector('[data-sheet-handle]')!;
    act(() => {
      touch(handle, 'touchstart', 10);
      touch(handle, 'touchmove', 10 + distance);
      touch(handle, 'touchend', 10 + distance);
      vi.advanceTimersByTime(400);
    });
  };

  it('meminta modal ditutup setelah digeser turun', () => {
    const change = vi.fn();
    show(change);
    drag(200);
    expect(change).toHaveBeenCalledWith(false);
  });

  it('mengembalikan modal yang menolak ditutup ke tempatnya', () => {
    show(() => {});
    drag(200);
    const frame = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(frame.style.transform).toBe('');
  });

  it('tidak menutup saat digeser ke atas', () => {
    const change = vi.fn();
    show(change);
    drag(-120);
    expect(change).not.toHaveBeenCalled();
  });
});
