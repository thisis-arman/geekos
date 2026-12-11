/**
 * Secrets that travel in URLs (the wall link token, the website-form key) must not reach the
 * logs. Request logging passes every URL through this first.
 */
export function redactUrl(url: string): string {
  return url
    .replace(/(\/wall\/)[^/?#]+/, '$1[redacted]')
    .replace(/([?&](?:key|token)=)[^&#]*/gi, '$1[redacted]');
}
