export function pagesRedirectTarget({ search, hash }: Pick<Location, 'search' | 'hash'>): string | null {
  const params = new URLSearchParams(search);
  if (params.get('__pages_redirect') !== '1') return null;
  const path = params.get('path');
  return path?.startsWith('/AccountResearcherPortal/') ? path + hash : null;
}
