/**
 * The event password a guest typed on the join screen, kept in memory only
 * until they pick their name. It never goes into the URL or browser history.
 */
let pending: { code: string; eventPassword: string } | null = null;

export function rememberEventPassword(code: string, eventPassword: string) {
  pending = eventPassword ? { code: code.toUpperCase(), eventPassword } : null;
}

export function eventPasswordFor(code: string): string {
  return pending && pending.code === code.toUpperCase() ? pending.eventPassword : '';
}

export function forgetEventPassword() {
  pending = null;
}
