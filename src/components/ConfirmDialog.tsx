import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface Props {
  title: string;
  note: string;
  action?: string;
  done?: string;
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
}

export default function ConfirmDialog({
  title,
  note,
  action = 'Hapus',
  done,
  onConfirm,
  onClose,
}: Props) {
  const run = () =>
    void onConfirm().then(
      () => {
        if (done) toast.success(done);
      },
      (e) => {
        toast.error((e as Error).message || 'Gagal diproses. Coba lagi.');
      },
    );
  return (
    <AlertDialog open onOpenChange={(on) => !on && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{note}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Kembali</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={run}
          >
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
