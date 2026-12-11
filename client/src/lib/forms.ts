import { type FieldValues, type Path, type UseFormSetError } from 'react-hook-form';
import { toast } from 'sonner';
import { ApiError } from './api';

/**
 * Shows an API error on the form: next to the field it names when there is one, otherwise as
 * a toast. Keeps every form's error handling identical.
 */
export function showFormError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
): void {
  if (error instanceof ApiError) {
    const details = error.details?.length ? error.details : [];
    if (details.length === 0 && error.field) details.push({ field: error.field, message: error.message });
    const matched = details.filter((detail) => fields.includes(detail.field));
    if (matched.length > 0) {
      matched.forEach((detail) => setError(detail.field as Path<T>, { message: detail.message }));
      return;
    }
    toast.error(error.message);
    return;
  }
  toast.error('Something went wrong. Please try again.');
}

/** Toasts any error from a mutation that has no form. */
export function toastError(error: unknown): void {
  toast.error(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
}
