/**
 * URL allow-list.
 *
 * External URLs are validated on the server before they are stored. Only
 * `http:` and `https:` are permitted; `javascript:`, `data:`, `file:`,
 * `blob:` and every other scheme are rejected.
 *
 * This mirrors the original application's `wbSafeUrl()` and adds a host
 * allow-list for content that may be framed.
 */

/** Schemes that are never accepted. */
export const BLOCKED_SCHEMES = [
  'javascript:',
  'data:',
  'file:',
  'blob:',
  'vbscript:',
  'about:',
  'chrome:',
  'chrome-extension:',
  'ws:',
  'wss:',
];

/** Hosts whose content may be embedded in a frame. */
export const EMBED_ALLOWED_HOSTS = [
  'portswigger.net',
  'owasp.org',
  'developer.mozilla.org',
  'cwe.mitre.org',
  'www.rfc-editor.org',
  'gchq.github.io',
  'regex101.com',
  'jwt.io',
  'petstore.swagger.io',
  'graphql.org',
  'www.postman.com',
  'ctftime.org',
  'book.hacktricks.xyz',
  'github.com',
];

/**
 * Normalise and validate an external URL.
 * Returns the absolute URL, or null when the URL is not acceptable.
 */
export function safeExternalUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const raw = input.trim();
  if (!raw) return null;
  if (raw.length > 2000) return null;

  let candidate = raw;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    // No scheme: treat a host-looking string as https, reject anything else.
    if (!/^[\w-]+(\.[\w-]+)+(\/|$|:)/.test(candidate)) return null;
    candidate = 'https://' + candidate;
  }

  const lower = candidate.toLowerCase();
  for (const scheme of BLOCKED_SCHEMES) {
    if (lower.startsWith(scheme)) return null;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  const protocol = url.protocol.toLowerCase();
  if (protocol !== 'https:' && protocol !== 'http:') return null;
  if (!url.hostname) return null;
  // Credentials in a URL are a phishing vector — reject them.
  if (url.username || url.password) return null;

  return url.href;
}

/** Is this host allowed to be framed? */
export function isEmbeddableHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return EMBED_ALLOWED_HOSTS.some((allowed) => host === allowed || host.endsWith('.' + allowed));
  } catch {
    return false;
  }
}

/** Is this URL safe to store and later open in a new tab? */
export function isSafeBookmarkUrl(url: string): boolean {
  return safeExternalUrl(url) !== null;
}
