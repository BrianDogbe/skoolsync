/**
 * A random, practically unique id. Uses crypto.randomUUID() where the browser allows it.
 * That needs a secure page (https or localhost), so on a plain-http address, such as opening
 * the dev server from another device on the network, it falls back to crypto.getRandomValues(),
 * which is available everywhere.
 */
export function randomUuid(): string {
  if (typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      // Not allowed on this page; use the fallback below.
    }
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** An id for a new record, e.g. "stu-3f9c…", unique even when created in the same millisecond. */
export function newId(prefix: string): string {
  return `${prefix}-${randomUuid()}`;
}
