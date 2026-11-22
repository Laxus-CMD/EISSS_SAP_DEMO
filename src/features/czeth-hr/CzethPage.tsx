import { useState } from 'react';
import { useHub } from '@/services/store';
import { EmptyState, fieldClass } from '@/shared/components/ui';
import { sanitizeName } from '@/shared/lib/names';
import { ProfileCard } from './ProfileCard';
import { PunchConsole } from './PunchConsole';
import { RecordsTabs } from './RecordsTabs';

export function CzethPage() {
  const employees = useHub((s) => s.employees);
  const [employeeId, setEmployeeId] = useState(employees[0]?.employeeId ?? '');
  const employee = employees.find((item) => item.employeeId === employeeId) ?? employees[0];
  if (!employee) return <EmptyState title="No employees" hint="Czeth has not delivered any employees yet." />;

  return (
    <div className="space-y-3">
      <label className="flex flex-wrap items-center gap-2 text-xs text-muted">
        Viewing as
        <select value={employee.employeeId} onChange={(event) => setEmployeeId(event.target.value)} className={`${fieldClass} max-w-full`}>
          {employees.map((item) => (
            <option key={item.employeeId} value={item.employeeId}>
              {item.employeeId} · {sanitizeName(item.rawFirstName, item.rawMiddleName, item.rawLastName)}
            </option>
          ))}
        </select>
        <span className="text-faint">Sample employees</span>
      </label>
      {/* Keyed so revealed IDs and pending punches never carry over to another employee. */}
      <div key={employee.employeeId} className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[320px_minmax(0,1fr)]">
        <ProfileCard employee={employee} />
        <div className="space-y-3">
          <PunchConsole employee={employee} />
          <RecordsTabs employeeId={employee.employeeId} />
        </div>
      </div>
    </div>
  );
}
