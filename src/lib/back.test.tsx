import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { closeTopLayer, useBackClose } from './back';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
const show = (node: ReactNode) => act(async () => root.render(node));
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => act(async () => root.unmount()));

/** Lapisan layar penuh, misalnya editor, dengan dialog yang bisa terbuka di atasnya. */
function Screen({
  dialog,
  onDialog,
  onLeave,
}: {
  dialog: boolean;
  onDialog: () => void;
  onLeave: () => void;
}) {
  useBackClose(true, onLeave);
  return (
    <Dialog open={dialog} onOpenChange={onDialog}>
      <DialogContent>
        <DialogTitle>Pratinjau</DialogTitle>
        <DialogDescription>Isi</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

describe('tombol kembali', () => {
  it('menutup dialog dulu, bukan halaman di bawahnya', async () => {
    const [onDialog, onLeave] = [vi.fn(), vi.fn()];
    await show(<Screen dialog onDialog={onDialog} onLeave={onLeave} />);
    await act(async () => {
      expect(closeTopLayer()).toBe(true);
    });
    expect(onDialog).toHaveBeenCalledOnce();
    expect(onLeave).not.toHaveBeenCalled();
  });
  it('tanpa dialog, lapisan halamannya yang ditutup', async () => {
    const onLeave = vi.fn();
    await show(<Screen dialog={false} onDialog={vi.fn()} onLeave={onLeave} />);
    expect(closeTopLayer()).toBe(true);
    expect(onLeave).toHaveBeenCalledOnce();
  });
  it('tidak ada lapisan berarti boleh pindah halaman', () =>
    expect(closeTopLayer()).toBe(false));
});
