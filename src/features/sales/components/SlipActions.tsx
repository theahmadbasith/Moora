import type { ElementType } from 'react';
import { Download, Loader2, Printer, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import WhatsAppIcon from '@/components/ui/WhatsAppIcon';
import type { Slip } from '@/hooks/use-slip';

export default function SlipActions({ slip }: { slip: Slip }) {
  const icon = (kind: Slip['busy'], Icon: ElementType) =>
    slip.busy === kind ? <Loader2 className="animate-spin" /> : <Icon />;
  return (
    <div className="grid grid-cols-3 gap-2">
      <Button
        className="col-span-3 h-12 text-base"
        disabled={!!slip.busy}
        onClick={() => void slip.print()}
      >
        {icon('cetak', Printer)}Cetak
      </Button>
      <Button
        variant="outline"
        className="h-12 px-2"
        disabled={!!slip.busy}
        onClick={() => void slip.whatsapp()}
      >
        {icon('wa', WhatsAppIcon)}WhatsApp
      </Button>
      <Button
        variant="outline"
        className="h-12 px-2"
        disabled={!!slip.busy}
        onClick={() => void slip.share()}
      >
        {icon('bagikan', Share2)}Bagikan
      </Button>
      <Button
        variant="outline"
        className="h-12 px-2"
        disabled={!!slip.busy}
        onClick={() => void slip.save()}
      >
        {icon('simpan', Download)}Simpan
      </Button>
    </div>
  );
}
