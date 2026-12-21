/**
 * Optional sub-path deployment (e.g. https://example.jp/openvpm/).
 *
 * Set NEXT_PUBLIC_BASE_PATH=/openvpm at build time. Next.js prefixes <Link>,
 * router navigation and /_next assets itself; plain fetch() calls, <a href>
 * and window.location calls go through withBasePath(). Empty by default, so a
 * normal root deployment is unchanged.
 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "")
  .trim()
  .replace(/\/+$/, "");

export function withBasePath(path: string): string {
  if (!BASE_PATH || !path.startsWith("/") || path.startsWith("//")) return path;
  if (path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) return path;
  return `${BASE_PATH}${path}`;
}

let fetchPatched = false;

/** Prefix same-origin absolute fetch("/api/...") calls in the browser. */
export function installBasePathFetch(): void {
  if (!BASE_PATH || fetchPatched || typeof window === "undefined") return;
  fetchPatched = true;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
    original(typeof input === "string" ? withBasePath(input) : input, init);
}
