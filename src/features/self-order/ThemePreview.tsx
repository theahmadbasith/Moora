import type { CSSProperties } from 'react';

interface Look {
  page: CSSProperties;
  card: CSSProperties;
  button: CSSProperties;
  ink: string;
  soft: string;
}

/** Warna tema toko yang sedang dipakai, jadi contohnya sama dengan halaman aslinya. */
const ACCENT = 'hsl(var(--primary))';
const LOOKS: Record<string, Look> = {
  standar: {
    page: { background: '#f8fafc' },
    card: {
      background: '#ffffff',
      border: '1px solid #e2e8f0',
      borderRadius: 8,
    },
    button: { background: ACCENT, borderRadius: 7 },
    ink: '#0f172a',
    soft: '#cbd5e1',
  },
  neobrutalism: {
    page: { background: '#fffbeb' },
    card: {
      background: '#ffffff',
      border: '2px solid #0f172a',
      borderRadius: 4,
      boxShadow: '3px 3px 0 #0f172a',
    },
    button: {
      background: ACCENT,
      border: '2px solid #0f172a',
      borderRadius: 4,
      boxShadow: '2px 2px 0 #0f172a',
    },
    ink: '#0f172a',
    soft: '#94a3b8',
  },
  glashmorphism: {
    page: {
      background:
        'radial-gradient(circle at 15% 10%, #bae6fd, transparent 55%), radial-gradient(circle at 90% 75%, #c7d2fe, transparent 55%), #eff6ff',
    },
    card: {
      background: 'rgb(255 255 255 / 0.62)',
      border: '1px solid rgb(255 255 255 / 0.9)',
      borderRadius: 10,
      boxShadow: '0 6px 16px rgb(30 64 175 / 0.12)',
    },
    button: { background: ACCENT, borderRadius: 9 },
    ink: '#1e293b',
    soft: '#94a3b8',
  },
  claymorphism: {
    page: { background: '#eef2f7' },
    card: {
      background: '#ffffff',
      borderRadius: 14,
      boxShadow:
        '0 7px 14px rgb(15 23 42 / 0.10), inset 0 -4px 7px rgb(15 23 42 / 0.07), inset 0 4px 7px #ffffff',
    },
    button: {
      background: ACCENT,
      borderRadius: 12,
      boxShadow:
        '0 5px 10px hsl(var(--primary) / 0.35), inset 0 -3px 6px rgb(0 0 0 / 0.18), inset 0 3px 6px rgb(255 255 255 / 0.35)',
    },
    ink: '#1e293b',
    soft: '#cbd5e1',
  },
};

const FOOD = ['#c08457', '#d9a441', '#7c9a5c', '#b45309'];
const bar = (
  width: string,
  height: number,
  background: string,
): CSSProperties => ({ width, height, background, borderRadius: height });

/** Halaman menu pelanggan dalam ukuran kecil, digambar dengan gaya tema yang dipilih. */
export default function ThemePreview({ theme }: { theme: string }) {
  const look = LOOKS[theme] ?? LOOKS.standar;
  return (
    <span
      aria-hidden="true"
      className="flex h-44 w-full flex-col gap-2.5 overflow-hidden rounded-xl p-3"
      style={look.page}
    >
      <span className="flex items-center gap-2">
        <span className="size-5 rounded-full" style={{ background: ACCENT }} />
        <span className="flex flex-col gap-1">
          <span style={bar('3.25rem', 5, look.ink)} />
          <span style={bar('2.25rem', 3, look.soft)} />
        </span>
      </span>
      <span className="grid flex-1 grid-cols-2 gap-2.5">
        {FOOD.slice(0, 2).map((color, index) => (
          <span
            key={color}
            className="flex flex-col gap-1.5 p-1.5"
            style={look.card}
          >
            <span
              className="flex-1 rounded"
              style={{
                background: `linear-gradient(140deg, ${color}, ${FOOD[index + 2]})`,
              }}
            />
            <span style={bar('80%', 4, look.ink)} />
            <span style={bar('50%', 4, ACCENT)} />
          </span>
        ))}
      </span>
      <span
        className="flex h-7 items-center justify-between px-2.5"
        style={look.button}
      >
        <span style={bar('1.75rem', 4, 'rgb(255 255 255 / 0.9)')} />
        <span style={bar('2.5rem', 4, 'rgb(255 255 255 / 0.9)')} />
      </span>
    </span>
  );
}
