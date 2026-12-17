export function readPreference<T>(
  key: string,
  fallback: T,
  valid: (value: unknown) => value is T,
): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(`reset:${key}`) ?? 'null');
    return valid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}
export function savePreference(key: string, value: unknown): void {
  try {
    localStorage.setItem(`reset:${key}`, JSON.stringify(value));
  } catch {
    /* Navigation utilisable sans stockage. */
  }
}
