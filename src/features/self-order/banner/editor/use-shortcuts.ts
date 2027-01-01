import { useEffect, useRef } from 'react';
import { heightOf, type Layer } from '@/banner/model';
import { tidy } from './geometry';
import { editLayers, reorder, setGroup } from './ops';
import type { Editor } from './use-editor';

const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    !!target.closest(
      'input, textarea, [role="slider"], [role="dialog"], [role="listbox"]',
    ));
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Pintasan papan ketik yang sudah umum di editor gambar. */
export function useShortcuts(editor: Editor, save: () => void) {
  const now = useRef({ editor, save });
  now.current = { editor, save };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { editor: e, save: store } = now.current;
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (command && key === 's') {
        event.preventDefault();
        store();
        return;
      }
      if (typing(event.target)) return;
      const run = (action: () => void) => {
        event.preventDefault();
        action();
      };
      if (command && key === 'z') return run(event.shiftKey ? e.redo : e.undo);
      if (command && key === 'y') return run(e.redo);
      if (command && key === 'v') return run(e.paste);
      if (command && key === 'a')
        return run(() =>
          e.select(
            e.design.layers
              .filter((layer) => !layer.hidden && !layer.locked)
              .map((layer) => layer.id),
          ),
        );
      if (!e.ids.length) return;
      if (command && key === 'c') return run(e.copy);
      if (command && key === 'x')
        return run(() => {
          e.copy();
          e.remove();
        });
      if (command && key === 'd') return run(e.duplicate);
      if (command && key === 'g')
        return run(() =>
          e.set((design) => setGroup(design, e.ids, !event.shiftKey)),
        );
      if (key === ']' || key === '[')
        return run(() =>
          e.set((design) =>
            reorder(
              design,
              e.ids,
              key === ']'
                ? command
                  ? 'depan'
                  : 'naik'
                : command
                  ? 'belakang'
                  : 'turun',
            ),
          ),
        );
      if (key === 'delete' || key === 'backspace') return run(e.remove);
      if (key === 'escape') return run(() => e.select([]));
      const arrow = ARROWS[event.key];
      if (arrow)
        run(() => {
          const step = event.shiftKey ? 2 : 0.25;
          e.set(
            (design) =>
              editLayers(design, e.ids, (layer) =>
                layer.locked
                  ? layer
                  : ({
                      ...layer,
                      x: tidy(layer.x + arrow[0] * step),
                      y: tidy(
                        layer.y + (arrow[1] * step) / heightOf(design.ratio),
                      ),
                    } as Layer),
              ),
            `panah-${e.ids.join()}`,
          );
        });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
