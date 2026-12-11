import { useEffect } from 'react';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { Button } from '@/components/ui/Button';
import { reportClientError } from '@/lib/errorReporting';

/** Shown when a screen crashes or fails to load (for example after a new release). */
export function RouteError() {
  const error = useRouteError();
  useEffect(() => {
    // A 404 from the router is not a crash; anything else is reported.
    if (!isRouteErrorResponse(error)) reportClientError(error);
  }, [error]);
  const message = isRouteErrorResponse(error) ? error.statusText : 'This screen ran into a problem.';
  return (
    <main className="mx-auto max-w-md p-8 text-center">
      <h1 className="text-xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink-muted">{message} Reloading usually fixes it.</p>
      <div className="mt-5 flex justify-center gap-2">
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <Link
          to="/"
          className="inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold text-accent"
        >
          Go to My Day
        </Link>
      </div>
    </main>
  );
}
