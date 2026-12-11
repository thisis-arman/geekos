import { useState } from 'react';
import { PageHeader, Tabs } from '@/components/ui/Layout';
import { useMe } from '@/lib/boot';
import { CompanySettings } from './CompanySettings';
import { DepartmentsSettings } from './DepartmentsSettings';
import { HolidaysSettings } from './HolidaysSettings';
import { SitesSettings } from './SitesSettings';
import { DataSettings } from './DataSettings';
import { WallLinkSettings } from './WallLinkSettings';

type Section = 'company' | 'departments' | 'sites' | 'holidays' | 'wall' | 'data';

/** Company setup (ORG-01–06). Company settings are Owner-only; the rest Owner and Admin. */
export function SettingsPage() {
  const me = useMe();
  const sections: { value: Section; label: string }[] = [
    ...(me.role === 'owner' ? [{ value: 'company' as const, label: 'Company' }] : []),
    { value: 'departments', label: 'Departments' },
    { value: 'sites', label: 'Sites' },
    { value: 'holidays', label: 'Holidays' },
    { value: 'wall', label: 'Wall screen' },
    { value: 'data', label: 'Data' },
  ];
  const [section, setSection] = useState<Section>(sections[0]?.value ?? 'departments');

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Settings" subtitle="Company setup, departments, sites and holidays." />
      <div className="mb-5">
        <Tabs label="Settings sections" tabs={sections} value={section} onChange={setSection} />
      </div>
      {section === 'company' && <CompanySettings />}
      {section === 'departments' && <DepartmentsSettings />}
      {section === 'sites' && <SitesSettings />}
      {section === 'holidays' && <HolidaysSettings />}
      {section === 'wall' && <WallLinkSettings />}
      {section === 'data' && <DataSettings />}
    </div>
  );
}
