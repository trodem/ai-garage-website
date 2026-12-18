/**
 * Strip leading/trailing whitespace before length checks and Auth calls.
 * Mirrors the app's `src/constants/authPassword.ts` (`normalizeAuthPassword`): the app
 * trims on sign-in, so a password saved here with a trailing space could never be retyped.
 */
export function normalizeAuthPassword(password: string): string {
  return password.trim();
}
