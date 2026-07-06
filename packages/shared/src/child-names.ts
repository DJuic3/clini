export function isPlaceholderChildName(name: string | null | undefined): boolean {
  if (!name?.trim()) return true;
  return /'s child( case)?$/i.test(name.trim());
}

export function stripPlaceholderChildSuffix(name: string): string {
  return name.trim().replace(/'s child( case)?$/i, '').trim();
}

export function resolveChildDisplayName(
  fullName: string | null | undefined,
  options?: {
    confirmedName?: string | null;
    fallback?: string;
    pendingFallback?: string;
  },
): string {
  const fallback = options?.fallback ?? 'Child details';
  const pendingFallback = options?.pendingFallback ?? 'Name pending confirmation';

  const confirmed = options?.confirmedName?.trim();
  if (confirmed && !isPlaceholderChildName(confirmed)) {
    return confirmed;
  }

  const raw = fullName?.trim();
  if (!raw) return pendingFallback || fallback;

  if (isPlaceholderChildName(raw)) {
    const stripped = stripPlaceholderChildSuffix(raw);
    return stripped || pendingFallback || fallback;
  }

  return raw;
}
