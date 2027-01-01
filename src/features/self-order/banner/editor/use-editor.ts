import { useCallback, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  MAX_LAYERS,
  type BannerDesign,
  type Layer,
  type LayerKind,
} from '@/banner/model';
import type { Heights } from './geometry';
import { change, redo, undo, type Timeline } from './history';
import {
  addLayers,
  copyLayers,
  editLayers,
  removeLayers,
  room,
  withGroup,
} from './ops';

export type PanelId =
  'templat' | 'teks' | 'elemen' | 'foto' | 'latar' | 'lapisan' | 'atur';
type Update = BannerDesign | ((design: BannerDesign) => BannerDesign);

/** Keadaan editor: riwayat desain, lapisan terpilih, papan klip, dan panel yang terbuka. */
export function useEditor(start: () => BannerDesign) {
  const [time, setTime] = useState<Timeline<BannerDesign>>(() => ({
    past: [],
    now: start(),
    next: [],
  }));
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [panel, setPanel] = useState<PanelId>('templat');
  /** Di layar sempit, pengaturan lapisan menempati tempat panel. */
  const [inspecting, setInspecting] = useState(false);
  const clipboard = useRef<Layer[]>([]);
  const heights = useRef<Heights>({});
  const design = time.now;

  const set = useCallback(
    (next: Update, tag?: string) =>
      setTime((current) =>
        change(
          current,
          typeof next === 'function' ? next(current.now) : next,
          tag,
        ),
      ),
    [],
  );
  const layers = useMemo(
    () => design.layers.filter((layer) => selected.includes(layer.id)),
    [design, selected],
  );
  const ids = useMemo(() => layers.map((layer) => layer.id), [layers]);

  const select = useCallback((next: string[], open = true) => {
    setSelected(next);
    setEditing(null);
    setInspecting(open && next.length > 0);
  }, []);
  const pick = (id: string, more: boolean) => {
    const family = withGroup(design, [id]);
    if (!more) return select(family);
    const on = selected.includes(id);
    select(
      on
        ? selected.filter((item) => !family.includes(item))
        : [...selected, ...family],
    );
  };
  const add = (fresh: Layer[]) => {
    if (room(design) < fresh.length) {
      toast.error(`Satu banner paling banyak ${MAX_LAYERS} lapisan.`);
      return;
    }
    set((current) => addLayers(current, fresh));
    select(fresh.map((layer) => layer.id));
  };
  const edit = <K extends LayerKind>(
    kind: K,
    fields: Partial<Omit<Extract<Layer, { kind: K }>, 'kind'>>,
    tag?: string,
  ) =>
    set(
      (current) =>
        editLayers(current, ids, (layer) =>
          layer.kind === kind ? ({ ...layer, ...fields } as Layer) : layer,
        ),
      tag && `${tag}-${ids.join()}`,
    );
  /** Isian yang dimiliki semua jenis lapisan. */
  const editAll = (
    fields: Partial<
      Pick<
        Layer,
        | 'name'
        | 'x'
        | 'y'
        | 'w'
        | 'rotate'
        | 'opacity'
        | 'locked'
        | 'hidden'
        | 'motion'
      >
    >,
    tag?: string,
  ) =>
    set(
      (current) =>
        editLayers(current, ids, (layer) => ({ ...layer, ...fields }) as Layer),
      tag && `${tag}-${ids.join()}`,
    );

  return {
    design,
    set,
    layers,
    ids,
    select,
    pick,
    add,
    edit,
    editAll,
    editing,
    setEditing,
    panel,
    heights,
    inspecting,
    setInspecting,
    openPanel: (next: PanelId) => {
      setPanel(next);
      setInspecting(false);
    },
    dirty: time.past.length > 0,
    canUndo: time.past.length > 0,
    canRedo: time.next.length > 0,
    undo: () => {
      setTime(undo);
      setEditing(null);
    },
    redo: () => {
      setTime(redo);
      setEditing(null);
    },
    remove: () => {
      if (layers.some((layer) => layer.locked))
        toast.info('Lapisan yang terkunci tidak dihapus.');
      set((current) => removeLayers(current, ids));
      select([]);
    },
    duplicate: () => {
      if (layers.length) add(copyLayers(layers));
    },
    copy: () => {
      clipboard.current = layers;
    },
    paste: () => {
      if (!clipboard.current.length) return;
      const fresh = copyLayers(clipboard.current);
      // Tempelan berikutnya bergeser lagi supaya tidak bertumpuk.
      clipboard.current = fresh;
      add(fresh);
    },
  };
}
export type Editor = ReturnType<typeof useEditor>;
