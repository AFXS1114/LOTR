/** An expected, user-fixable problem. Its message is safe to show in the UI. */
export class DomainError extends Error {
  readonly isDomainError = true;
  constructor(message: string) {
    super(message);
    this.name = 'DomainError';
    Object.setPrototypeOf(this, DomainError.prototype);
  }
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && (e as { isDomainError?: boolean }).isDomainError) {
    return (e as Error).message;
  }
  console.error(e);
  return 'Something went wrong. Please try again.';
}
