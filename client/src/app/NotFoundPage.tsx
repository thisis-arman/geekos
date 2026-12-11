import { Link } from 'react-router';
import { EmptyState } from '@/components/ui/Feedback';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg pt-10">
      <EmptyState
        title="This page does not exist"
        action={
          <Link to="/" className="text-sm font-semibold text-accent">
            Go to My Day
          </Link>
        }
      >
        The link may be old, or the item was removed.
      </EmptyState>
    </div>
  );
}
