import { type HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/** The white rounded surface every block of content sits on. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-card border border-line bg-card p-5', className)} {...props} />;
}
