import { useEffect, useState } from 'react';
import { getPlatform, isNative } from '@/lib/native';
import { OfflineQueueService } from '@/lib/offlineQueue';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';

type DiagState = {
  platform: string;
  native: boolean;
  userAgent: string;
  pendingSync: number;
  online: boolean;
  bridge: boolean;
  printerStatus: Record<string, any>;
};

export default function DiagnosticsPanel() {
  const [state, setState] = useState<DiagState | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const pending = (await OfflineQueueService.getQueue()).length;
      const online = await OfflineQueueService.isOnline();
      const printerStatus = (() => { try { return JSON.parse(localStorage.getItem('moora_printer_test_status') || '{}'); } catch { return {}; } })();
      setState({
        platform: getPlatform(),
        native: isNative(),
        userAgent: navigator.userAgent,
        pendingSync: pending,
        online,
        bridge: !!(window as any).MooraNative,
        printerStatus,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  if (!state) return <div className="text-xs text-muted-foreground">Memuat diagnostik...</div>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Info sistem untuk troubleshooting (printer, perangkat, dan sinkronisasi).</p>
        <Button variant="outline" size="sm" className="h-8 text-xs gap-1" onClick={load} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
        <div className="p-3 rounded-lg border bg-background"><span className="font-semibold">Platform:</span> {state.platform} {state.native ? '(native)' : '(web)'}</div>
        <div className="p-3 rounded-lg border bg-background"><span className="font-semibold">Online:</span> {state.online ? 'Ya' : 'Tidak'}</div>
        <div className="p-3 rounded-lg border bg-background"><span className="font-semibold">Pending Sync:</span> {state.pendingSync}</div>
        <div className="p-3 rounded-lg border bg-background"><span className="font-semibold">Android Bridge:</span> {state.bridge ? 'Tersedia' : 'Tidak terdeteksi'}</div>
      </div>
      <div className="p-3 rounded-lg border bg-background">
        <p className="font-semibold text-[11px] mb-1">Status Tes Printer</p>
        <pre className="text-[10px] whitespace-pre-wrap text-muted-foreground">{JSON.stringify(state.printerStatus, null, 2) || '{}'}</pre>
      </div>
      <div className="p-3 rounded-lg border bg-background">
        <p className="font-semibold text-[11px] mb-1">User Agent</p>
        <p className="text-[10px] text-muted-foreground break-all">{state.userAgent}</p>
      </div>
    </div>
  );
}
