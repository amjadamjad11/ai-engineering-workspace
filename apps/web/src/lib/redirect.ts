export function sanitizeRedirectPath(
  value: string | null | undefined,
  fallback = '/dashboard',
): string {
  if (!value || typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\')
  ) {
    return fallback;
  }
  return trimmed;
}
