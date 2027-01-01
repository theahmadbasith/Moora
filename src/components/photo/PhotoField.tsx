import { useState } from 'react';
import { Camera, ImageIcon, ImagePlus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FileButton } from '@/components/ui/file-button';
import { cn } from '@/lib/utils';
import PhotoCropModal from './PhotoCropModal';

interface Props {
  label: string;
  value: string;
  onChange: (photo: string) => void;
  aspectRatio?: number;
  note?: string;
  className?: string;
}

/** Isian foto: ambil dari galeri atau kamera, potong, ganti, dan hapus. Nilainya alamat foto atau data URL yang belum diunggah. */
export default function PhotoField({
  label,
  value,
  onChange,
  aspectRatio = 1,
  note,
  className,
}: Props) {
  const [file, setFile] = useState<File | null>(null);
  const wide = aspectRatio > 1;
  return (
    <div role="group" aria-label={label} className={cn('min-w-0', className)}>
      <div className={cn('flex gap-3', wide ? 'flex-col' : 'items-center')}>
        <div
          className={cn(
            'relative shrink-0 overflow-hidden rounded-2xl border bg-muted/50',
            wide ? 'w-full' : 'size-24',
          )}
          style={wide ? { aspectRatio } : undefined}
        >
          {value ? (
            <img src={value} alt={label} className="size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center text-muted-foreground">
              <ImageIcon
                aria-hidden="true"
                className={wide ? 'size-9' : 'size-7'}
                strokeWidth={1.5}
              />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex gap-2">
            <FileButton
              label={value ? 'Ganti' : 'Galeri'}
              icon={<ImagePlus />}
              className="h-11 min-w-0 flex-1 px-3"
              onPick={setFile}
            />
            <FileButton
              label="Kamera"
              icon={<Camera />}
              capture="environment"
              className="h-11 min-w-0 flex-1 px-3"
              onPick={setFile}
            />
            {value && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-11 shrink-0 text-destructive"
                aria-label={`Hapus ${label.toLowerCase()}`}
                onClick={() => onChange('')}
              >
                <Trash2 />
              </Button>
            )}
          </div>
          {note && (
            <p className="text-sm font-normal text-muted-foreground">{note}</p>
          )}
        </div>
      </div>
      <PhotoCropModal
        open={!!file}
        file={file}
        aspectRatio={aspectRatio}
        onOpenChange={(on) => !on && setFile(null)}
        onCropped={(photo) => {
          onChange(photo);
          setFile(null);
        }}
      />
    </div>
  );
}
