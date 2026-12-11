import { Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { currentPushSubscription, disablePush, enablePush, pushSupported } from '@/lib/pwa';
import { toastError } from '@/lib/forms';

/** PLUS-02: turn phone alerts on or off for this browser. */
export function PhoneAlerts() {
  const [state, setState] = useState<'loading' | 'on' | 'off' | 'unsupported'>('loading');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!pushSupported()) {
      setState('unsupported');
      return;
    }
    void currentPushSubscription().then((subscription) => setState(subscription ? 'on' : 'off'));
  }, []);
  if (state === 'loading') return null;
  if (state === 'unsupported')
    return (
      <p className="text-sm text-ink-muted">
        This browser cannot show phone alerts. On iPhone, add GeekOS to the home screen first.
      </p>
    );
  const toggle = async () => {
    setBusy(true);
    try {
      if (state === 'on') {
        await disablePush();
        setState('off');
        toast.success('Phone alerts are off on this device');
      } else {
        const result = await enablePush();
        if (result === 'enabled') {
          setState('on');
          toast.success('Phone alerts are on for this device');
        } else
          toast.error(
            result === 'denied'
              ? 'Alerts are blocked. Allow notifications for GeekOS in the browser settings.'
              : 'Phone alerts are not set up on the server yet.',
          );
      }
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-canvas px-3 py-2">
      <Smartphone className="size-4 text-ink-muted" />
      <span className="flex-1 text-sm">
        {state === 'on' ? 'Phone alerts are on for this device.' : 'Phone alerts are off for this device.'}
      </span>
      <Button
        size="sm"
        variant={state === 'on' ? 'secondary' : 'primary'}
        loading={busy}
        onClick={() => void toggle()}
      >
        {state === 'on' ? 'Turn off' : 'Turn on'}
      </Button>
    </div>
  );
}
