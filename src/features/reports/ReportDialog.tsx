import { useState } from 'react';
import { FileSpreadsheet, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Disclosure } from '@/components/ui/disclosure';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ReportDoc } from '@/domain/report';
import SlipActions from '@/features/sales/components/SlipActions';
import { useDbQuery, type StoreSettings } from '@/hooks/db-hooks';
import { useSlip } from '@/hooks/use-slip';
import { printHtml } from '@/lib/print-helper';
import ReportPaper, { PRINT_CSS } from './ReportPaper';
import { periodText, reportName, reportText, saveExcel } from './report-file';

export default function ReportDialog({
  doc,
  onClose,
}: {
  doc: ReportDoc;
  onClose: () => void;
}) {
  const store = useDbQuery<StoreSettings>('storeSettings')[0];
  const name = reportName(doc);
  const [text, setText] = useState(() => reportText(doc));
  const slip = useSlip(name, () => undefined, text);
  const [saving, setSaving] = useState(false);
  // Laporan dicetak sebagai tulisan di kertas A4, bukan gambar, supaya tajam dan terpotong rapi per halaman.
  const print = async () => {
    try {
      await printHtml(slip.ref.current!.innerHTML, name, PRINT_CSS);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const excel = async () => {
    setSaving(true);
    try {
      if (await saveExcel(doc, store?.storeName ?? ''))
        toast.success('Excel disimpan.');
    } catch (e) {
      toast.error((e as Error).message || 'Excel gagal dibuat.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-w-4xl flex-col">
        <DialogHeader className="text-left">
          <DialogTitle>{doc.title}</DialogTitle>
          <DialogDescription>
            {doc.place}, {periodText(doc)}
          </DialogDescription>
        </DialogHeader>
        <div
          role="region"
          aria-label="Laporan"
          tabIndex={0}
          className="-mx-2 min-h-0 flex-1 overflow-auto rounded-xl bg-muted p-3"
        >
          <div className="mx-auto w-fit">
            <ReportPaper ref={slip.ref} doc={doc} store={store} />
          </div>
        </div>
        <Disclosure title="Ubah pesan WhatsApp">
          <Textarea
            aria-label="Pesan WhatsApp"
            rows={5}
            maxLength={2000}
            className="leading-relaxed"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Disclosure>
        <SlipActions slip={{ ...slip, print }} />
        <Button
          variant="outline"
          className="h-12"
          disabled={saving}
          onClick={() => void excel()}
        >
          {saving ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />}
          Simpan Excel
        </Button>
      </DialogContent>
    </Dialog>
  );
}
