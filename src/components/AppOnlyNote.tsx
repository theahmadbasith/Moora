import { useEffect } from 'react';
import { Download, MonitorSmartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { fileSize, type UpdateTarget } from '@/domain/release';
import { openExternal } from '@/lib/native';
import { checkForUpdate, useUpdates } from '@/lib/updates';

const NAMES: Record<UpdateTarget, string> = {
  android: 'Android (APK)',
  windows: 'Windows (EXE)',
};

/** Tombol unduh langsung ke berkasnya. Kosong selama belum ada rilis yang terbit. */
export function DownloadButtons({
  targets = ['android', 'windows'],
}: {
  targets?: UpdateTarget[];
}) {
  const { release } = useUpdates();
  useEffect(() => void checkForUpdate(true), []);
  const files = targets.flatMap((target) => {
    const file = release?.files[target];
    return file ? [{ target, file }] : [];
  });
  if (!files.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {files.map(({ target, file }) => (
        <Button
          key={target}
          variant="outline"
          className="h-11 max-sm:flex-1"
          onClick={() => void openExternal(file.url)}
        >
          <Download />
          {NAMES[target]}
          <span className="font-normal text-muted-foreground">
            {fileSize(file.size)}
          </span>
        </Button>
      ))}
    </div>
  );
}

/** Penjelasan untuk fitur yang butuh perangkat keras dan tidak bisa dijalankan browser. */
export default function AppOnlyNote({
  title,
  children,
  targets,
}: {
  title: string;
  children: React.ReactNode;
  targets?: UpdateTarget[];
}) {
  return (
    <section className="flex gap-3.5 rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:p-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
        <MonitorSmartphone className="size-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <h3 className="font-semibold">{title}</h3>
          <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
            {children}
          </p>
        </div>
        <DownloadButtons targets={targets} />
      </div>
    </section>
  );
}
