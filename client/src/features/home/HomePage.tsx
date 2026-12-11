import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/Layout';
import { StatusDot } from '@/components/ui/StatusDot';
import { useMe } from '@/lib/boot';
import { useHealth } from './useHealth';

function healthStatus(
  failed: boolean,
  status: string | undefined,
): { tone: 'bad' | 'good' | 'muted'; label: string } {
  if (failed) return { tone: 'bad', label: 'API not reachable' };
  if (status === 'ok') return { tone: 'good', label: 'API and database connected' };
  return { tone: 'muted', label: 'Checking the API…' };
}

/** Temporary start page until My Day (checkpoint 6) replaces it. */
export function HomePage() {
  const me = useMe();
  const health = useHealth();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Hello, ${me.name.split(' ')[0]}`} subtitle="Welcome to GeekOS." />
      <Card className="space-y-2">
        <h2 className="font-semibold">System status</h2>
        <StatusDot {...healthStatus(health.isError, health.data?.status)} />
      </Card>
    </div>
  );
}
