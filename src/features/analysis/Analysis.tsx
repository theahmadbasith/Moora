import {
  CalendarClock,
  Repeat2,
  Store,
  UsersRound,
  UtensilsCrossed,
} from 'lucide-react';
import { useOutletScope } from '@/data/scope';
import ReportFrame from '@/features/reports/ReportFrame';
import { useDbQuery, type Outlet } from '@/hooks/db-hooks';
import OutletAnalysis from './OutletAnalysis';
import ProductAnalysis from './ProductAnalysis';
import StaffAnalysis from './StaffAnalysis';
import TimeAnalysis from './TimeAnalysis';
import TurnoverAnalysis from './TurnoverAnalysis';

const TABS = [
  { value: 'waktu', label: 'Waktu ramai', icon: <CalendarClock /> },
  { value: 'produk', label: 'Produk', icon: <UtensilsCrossed /> },
  { value: 'outlet', label: 'Outlet', icon: <Store /> },
  { value: 'stok', label: 'Perputaran stok', icon: <Repeat2 /> },
  { value: 'kasir', label: 'Kasir', icon: <UsersRound /> },
] as const;

/** Mengapa angkanya begitu dan apa yang sebaiknya dikerjakan. Angka resminya ada di Laporan Bisnis. */
export default function Analysis() {
  const scope = useOutletScope();
  const outlets = useDbQuery<Outlet>('outlets');
  // Satu outlet tidak punya pembanding, jadi tabnya tidak ditampilkan.
  const tabs =
    scope || outlets.length < 2
      ? TABS.filter((tab) => tab.value !== 'outlet')
      : TABS;
  return (
    <ReportFrame label="Jenis analisa" tabs={tabs}>
      {(tab, view) => {
        switch (tab) {
          case 'produk':
            return <ProductAnalysis {...view} />;
          case 'outlet':
            return <OutletAnalysis {...view} />;
          case 'stok':
            return <TurnoverAnalysis {...view} />;
          case 'kasir':
            return <StaffAnalysis {...view} />;
          default:
            return <TimeAnalysis {...view} />;
        }
      }}
    </ReportFrame>
  );
}
