/**
 * Prefix a root-relative internal path with the configured Astro base
 * (e.g. '/beginners-tee' on GitHub Pages). Leaves external, hash, and
 * already-prefixed URLs untouched.
 */
export function withBase(path: string): string {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return path;
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  if (!base) return path;
  if (path === base || path.startsWith(base + '/')) return path;
  return base + path;
}

/** Remove the configured base from a pathname (for active-nav comparisons). */
export function stripBase(pathname: string): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  if (!base) return pathname;
  if (pathname === base) return '/';
  if (pathname.startsWith(base + '/')) return pathname.slice(base.length);
  return pathname;
}
