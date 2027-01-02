import { useSearchParams } from 'react-router-dom';
import { ClipboardCheck, Users, Wallet } from 'lucide-react';
import { Segmented } from '@/components/ui/segmented';
import { usePermissions } from '@/hooks/use-permissions';
import AttendanceTab from './AttendanceTab';
import EmployeesTab from './EmployeesTab';
import PayrollTab from './PayrollTab';

const TABS = [
  {
    value: 'absensi',
    label: 'Absensi',
    icon: <ClipboardCheck />,
    module: 'attendance',
  },
  { value: 'karyawan', label: 'Karyawan', icon: <Users />, module: 'staff' },
  { value: 'gaji', label: 'Gaji & Komisi', icon: <Wallet />, module: 'staff' },
] as const;

export default function StaffPage() {
  const { canView } = usePermissions();
  const [params, setParams] = useSearchParams();
  const tabs = TABS.filter((tab) => canView(tab.module));
  const active = tabs.find((tab) => tab.value === params.get('tab')) ?? tabs[0];
  return (
    <div className="space-y-4 pb-10">
      {tabs.length > 1 && (
        <Segmented
          as="tab"
          fill
          label="Karyawan"
          value={active.value}
          onChange={(tab) => setParams({ tab })}
          options={tabs}
        />
      )}
      {active?.value === 'absensi' && <AttendanceTab />}
      {active?.value === 'karyawan' && <EmployeesTab />}
      {active?.value === 'gaji' && <PayrollTab />}
    </div>
  );
}
