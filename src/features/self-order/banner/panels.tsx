import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eraser, FlipHorizontal, ImageIcon, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { segment } from '@/components/RangePicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { MAX_STICKERS, NO_FILTER, cleanHtml, type BannerDesign, type Filter, type Sticker } from '@/domain/banner';
import PhotoCropModal from '@/features/inventory/components/PhotoCropModal';
import { useDbQuery, type Product } from '@/hooks/db-hooks';
import { cn } from '@/lib/utils';
import EraserBackgroundModal from './EraserBackgroundModal';

type Change = Partial<BannerDesign> | ((d: BannerDesign) => Partial<BannerDesign>);
interface Props { design: BannerDesign; set: (part: Change, tag?: string) => void }
const COLORS = ['#0f172a', '#1d4ed8', '#0e7490', '#15803d', '#ca8a04', '#ea580c', '#dc2626', '#be185d', '#7e22ce', '#ffffff'];
const LOOKS = { heading: [['glass', 'Transparan'], ['solid-white', 'Putih'], ['solid-dark', 'Hitam'], ['outline-white', 'Garis putih'], ['neon', 'Neon'], ['retro', 'Retro']], button: [['solid', 'Putih'], ['outline', 'Garis putih'], ['glass', 'Transparan'], ['soft-dark', 'Gelap'], ['neon', 'Biru laut'], ['retro', 'Retro']] };
const FILTERS: [keyof Filter, string, number, string][] = [['brightness', 'Kecerahan', 200, '%'], ['contrast', 'Kontras', 200, '%'], ['saturate', 'Kepekatan warna', 200, '%'], ['blur', 'Buram', 20, 'px']];

function Range({ label, value, min = 0, max, unit = '', onChange }: { label: string; value: number; min?: number; max: number; unit?: string; onChange: (n: number) => void }) {
  return <label className="block"><span className="flex justify-between"><span>{label}</span><span className="tabular-nums text-muted-foreground">{Math.round(value)}{unit}</span></span><input type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} className="h-9 w-full cursor-pointer accent-primary" /></label>;
}
function Color({ label, value, onChange }: { label: string; value: string; onChange: (c: string) => void }) {
  return <div><p className="mb-1.5">{label}</p><div className="flex flex-wrap gap-1.5">{COLORS.map(c => <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={value.toLowerCase() === c} onClick={() => onChange(c)} style={{ background: c }} className={cn('size-9 rounded-full border', value.toLowerCase() === c && 'ring-2 ring-primary ring-offset-2')} />)}<input type="color" aria-label={`${label} lain`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onChange={e => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded border bg-transparent p-0.5" /></div></div>;
}
function Filters({ value, onChange }: { value: Filter; onChange: (f: Filter, key: string) => void }) {
  return <details className="rounded-xl border p-3"><summary className="cursor-pointer">Atur warna gambar</summary><div className="mt-3 space-y-2">{FILTERS.map(([key, label, max, unit]) => <Range key={key} label={label} value={value[key]} max={max} unit={unit} onChange={n => onChange({ ...value, [key]: n }, key)} />)}<Button type="button" variant="outline" className="h-10" onClick={() => onChange(NO_FILTER, '')}>Kembalikan warna asli</Button></div></details>;
}

/** Kotak teks dengan tebal, miring, dan garis bawah. */
function RichText({ label, value, onChange }: { label: string; value: string; onChange: (html: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current && document.activeElement !== box.current) box.current.innerHTML = cleanHtml(value); }, [value]);
  const format = (command: string) => { box.current!.focus(); document.execCommand(command); onChange(box.current!.innerHTML); };
  return (
    <div><p className="mb-1.5">{label}</p><div className="overflow-hidden rounded-lg border focus-within:ring-2 focus-within:ring-ring">
      <div ref={box} role="textbox" aria-label={label} contentEditable suppressContentEditableWarning className="min-h-12 px-3 py-3 text-base leading-snug outline-none" onInput={e => onChange(e.currentTarget.innerHTML)} onPaste={e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }} />
      <div className="flex border-t">{[['bold', 'B', 'Tebal', 'font-bold'], ['italic', 'I', 'Miring', 'italic'], ['underline', 'U', 'Garis bawah', 'underline']].map(([command, letter, name, look]) => <button key={command} type="button" aria-label={`${name} ${label}`} onPointerDown={e => e.preventDefault()} onClick={() => format(command)} className={cn('size-10 hover:bg-accent', look)}>{letter}</button>)}</div>
    </div></div>
  );
}
const Look = ({ label, options, value, onChange }: { label: string; options: string[][]; value: string; onChange: (v: string) => void }) => <label className="block">{label}<select className="mt-1.5 h-12 w-full rounded-lg border bg-card px-3 text-base" value={value} onChange={e => onChange(e.target.value)}>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>;

export function TextPanel({ design: d, set }: Props) {
  return <>
    <RichText label="Judul" value={d.title} onChange={title => set({ title }, 'title')} />
    <RichText label="Keterangan" value={d.description} onChange={description => set({ description }, 'description')} />
    <RichText label="Label kecil di atas judul" value={d.heading} onChange={heading => set({ heading }, 'heading')} />
    <Look label="Gaya label" options={LOOKS.heading} value={d.headingStyle} onChange={headingStyle => set({ headingStyle })} />
    <label className="block">Tulisan tombol<Input maxLength={30} className="mt-1.5 h-12 text-base" value={d.buttonText} onChange={e => set({ buttonText: e.target.value }, 'buttonText')} /></label>
    <Look label="Gaya tombol" options={LOOKS.button} value={d.badgeStyle} onChange={badgeStyle => set({ badgeStyle })} />
    <label className="block">Tautan tombol<Input inputMode="url" placeholder="Kosong berarti membuka menu" className="mt-1.5 h-12 text-base" value={d.link} onChange={e => set({ link: e.target.value }, 'link')} /></label>
    <p className="text-muted-foreground">Bagian yang dikosongkan tidak ditampilkan.</p>
  </>;
}

const Pick = ({ label, onPick }: { label: string; onPick: (f: File) => void }) => <Button type="button" variant="outline" className="h-12 w-full" asChild><label className="cursor-pointer"><ImageIcon />{label}<input type="file" accept="image/*" aria-label={label} className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }} /></label></Button>;

export function BackgroundPanel({ design: d, set }: Props) {
  const [crop, setCrop] = useState<File | null>(null);
  const shade = (part: Partial<BannerDesign['shade']>, tag?: string) => set(now => ({ shade: { ...now.shade, ...part } }), tag);
  return <>
    <div role="group" aria-label="Jenis latar" className="grid grid-cols-3 rounded-xl border p-1">{([['gradient', 'Gradasi'], ['solid', 'Satu warna'], ['image', 'Gambar']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={d.bgType === id} className={cn(segment(d.bgType === id), 'px-1')} onClick={() => set({ bgType: id })}>{label}</button>)}</div>
    {d.bgType === 'solid' && <Color label="Warna" value={d.bgColor} onChange={bgColor => set({ bgColor }, 'bgColor')} />}
    {d.bgType === 'gradient' && <><Color label="Warna awal" value={d.left} onChange={left => set({ left }, 'left')} /><Color label="Warna akhir" value={d.right} onChange={right => set({ right }, 'right')} /><Range label="Arah" value={d.angle} max={360} unit="°" onChange={angle => set({ angle }, 'angle')} /></>}
    {d.bgType === 'image' && <>
      <Pick label={d.imageUrl ? 'Ganti gambar' : 'Pilih gambar'} onPick={setCrop} />
      {d.imageUrl && <><label className="flex min-h-11 items-center gap-4"><span className="flex-1">Lapisan gelap<span className="block text-muted-foreground">Supaya tulisan mudah dibaca.</span></span><Switch aria-label="Lapisan gelap" checked={d.shade.enabled} onCheckedChange={enabled => shade({ enabled })} /></label>
        {d.shade.enabled && <><Color label="Warna lapisan" value={d.shade.color} onChange={color => shade({ color }, 'shade-color')} /><Range label="Tebal di awal" value={d.shade.opacityLeft} max={100} unit="%" onChange={opacityLeft => shade({ opacityLeft }, 'shade-left')} /><Range label="Tebal di akhir" value={d.shade.opacityRight} max={100} unit="%" onChange={opacityRight => shade({ opacityRight }, 'shade-right')} /><Range label="Arah" value={d.shade.angle} max={360} unit="°" onChange={angle => shade({ angle }, 'shade-angle')} /></>}
        <Filters value={d.bgFilter} onChange={(bgFilter, key) => set({ bgFilter }, key && `bg-${key}`)} /></>}
    </>}
    <PhotoCropModal open={!!crop} file={crop} aspectRatio={21 / 9} disableCompression onOpenChange={on => !on && setCrop(null)} onCropped={imageUrl => { set({ imageUrl }); setCrop(null); }} />
  </>;
}

const readFile = (file: File) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.onerror = () => fail(r.error); r.readAsDataURL(file); });

export function StickerPanel({ design: d, set, selected, onSelect }: Props & { selected: string | null; onSelect: (id: string | null) => void }) {
  const products = useDbQuery<Product>('products').filter(p => p.photo).sort((a, b) => a.name.localeCompare(b.name));
  const [erase, setErase] = useState<Sticker | null>(null);
  const add = (imageUrl: string) => { const id = crypto.randomUUID(); set(now => ({ stickers: [...now.stickers, { id, imageUrl, x: 78, y: 50, scale: 1.6, rotate: 0, flipX: false, borderRadius: 0, filter: NO_FILTER }] })); onSelect(id); };
  const edit = (id: string, part: Partial<Sticker>, tag?: string) => set(now => ({ stickers: now.stickers.map(s => (s.id === id ? { ...s, ...part } : s)) }), tag && `${id}-${tag}`);
  const move = (at: number, to: number) => set(now => { const stickers = [...now.stickers]; stickers.splice(to, 0, ...stickers.splice(at, 1)); return { stickers }; });
  const icon = 'size-11 p-0';
  return <>
    {d.stickers.length < MAX_STICKERS ? <div className="space-y-2"><Pick label="Tambah gambar" onPick={f => void readFile(f).then(add, () => toast.error('Gambar tidak bisa dibaca.'))} />
      {products.length > 0 && <select aria-label="Ambil dari foto produk" className="h-12 w-full rounded-lg border bg-card px-3 text-base" value="" onChange={e => add(products.find(p => String(p.id) === e.target.value)!.photo!)}><option value="">Ambil dari foto produk</option>{products.map(p => <option key={String(p.id)} value={String(p.id)}>{p.name}</option>)}</select>}</div> : <p className="text-muted-foreground">Paling banyak {MAX_STICKERS} gambar per banner.</p>}
    {d.stickers.map((s, i) => (
      <div key={s.id} className={cn('rounded-xl border p-3', selected === s.id && 'border-primary')}>
        <div className="flex items-center gap-1"><button type="button" aria-expanded={selected === s.id} onClick={() => onSelect(selected === s.id ? null : s.id)} className="mr-auto flex min-h-11 items-center gap-3"><img src={s.imageUrl} alt="" className="size-11 rounded-lg bg-muted object-contain" />Gambar {i + 1}</button>
          <Button type="button" variant="ghost" className={icon} aria-label={`Ke belakang gambar ${i + 1}`} disabled={!i} onClick={() => move(i, i - 1)}><ArrowUp /></Button><Button type="button" variant="ghost" className={icon} aria-label={`Ke depan gambar ${i + 1}`} disabled={i === d.stickers.length - 1} onClick={() => move(i, i + 1)}><ArrowDown /></Button><Button type="button" variant="ghost" className={cn(icon, 'text-destructive')} aria-label={`Hapus gambar ${i + 1}`} onClick={() => { set({ stickers: d.stickers.filter(x => x.id !== s.id) }); onSelect(null); }}><Trash2 /></Button></div>
        {selected === s.id && <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2"><Button type="button" variant="outline" className="h-11 px-2" onClick={() => setErase(s)}><Eraser />Hapus latar</Button><Button type="button" variant="outline" className="h-11 px-2" aria-pressed={s.flipX} onClick={() => edit(s.id, { flipX: !s.flipX })}><FlipHorizontal />Balik</Button></div>
          <Range label="Ukuran" value={s.scale * 100} min={20} max={500} unit="%" onChange={n => edit(s.id, { scale: n / 100 }, 'scale')} /><Range label="Putar" value={s.rotate} min={-180} max={180} unit="°" onChange={rotate => edit(s.id, { rotate }, 'rotate')} /><Range label="Sudut membulat" value={s.borderRadius} max={50} unit="%" onChange={borderRadius => edit(s.id, { borderRadius }, 'radius')} />
          <Filters value={s.filter} onChange={(filter, key) => edit(s.id, { filter }, key)} />
        </div>}
      </div>
    ))}
    <EraserBackgroundModal open={!!erase} imageUrl={erase?.imageUrl ?? null} onOpenChange={on => !on && setErase(null)} onSave={imageUrl => { edit(erase!.id, { imageUrl }); setErase(null); }} />
  </>;
}
