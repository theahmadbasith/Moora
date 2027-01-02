import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Inbox, LockKeyhole, Wallet } from 'lucide-react';
import { CircleRp } from '@/components/ui/rupiah-icons';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { usePermissions } from '@/hooks/use-permissions';
import { hasDrawer, openDrawer } from '@/lib/printer';
import { CashMoveDialog, OpenShiftDialog } from './ShiftDialogs';
import { useShifts } from './use-shift';

/** Keadaan shift di layar kasir. Hanya tampil untuk akun yang boleh mengelola shift. */
export default function ShiftBar(props: {
  outletId: string;
  outletName: string;
}) {
  return usePermissions().canEdit('shifts') ? (
    <Bar key={props.outletId} {...props} />
  ) : null;
}

function Bar({
  outletId,
  outletName,
}: {
  outletId: string;
  outletName: string;
}) {
  const { shifts, open, loading } = useShifts(outletId);
  const [dialog, setDialog] = useState<'buka' | 'kas' | null>(null);
  const navigate = useNavigate();
  if (loading) return null;
  const since = open && new Date(open.openedAt);
  const today = since?.toDateString() === new Date().toDateString();
  return (
    <>
      {open ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="h-11">
              <Wallet className="text-emerald-700 dark:text-emerald-400" />
              Shift{' '}
              {since!.toLocaleString(
                'id-ID',
                today
                  ? { hour: '2-digit', minute: '2-digit' }
                  : { day: 'numeric', month: 'short' },
              )}
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            <DropdownMenuItem
              className="gap-3 py-3"
              onSelect={() => setDialog('kas')}
            >
              <CircleRp className="size-4" />
              Kas keluar atau masuk
            </DropdownMenuItem>
            {hasDrawer() && (
              <DropdownMenuItem
                className="gap-3 py-3"
                onSelect={() =>
                  void openDrawer().then(
                    (ok) => ok && toast.success('Laci dibuka.'),
                  )
                }
              >
                <Inbox className="size-4" />
                Buka laci uang
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              className="gap-3 py-3"
              onSelect={() =>
                navigate('/admin/shifts', { state: { outletId } })
              }
            >
              <LockKeyhole className="size-4" />
              Tutup shift
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button
          variant="outline"
          className="h-11 border-amber-500 bg-amber-50 text-amber-950 hover:bg-amber-100 hover:text-amber-950"
          onClick={() => setDialog('buka')}
        >
          <Wallet />
          Buka shift
        </Button>
      )}
      {dialog === 'buka' && (
        <OpenShiftDialog
          outlet={{ id: outletId, name: outletName }}
          lastCash={shifts[0]?.countedCash}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'kas' && open && (
        <CashMoveDialog shift={open} onClose={() => setDialog(null)} />
      )}
    </>
  );
}
