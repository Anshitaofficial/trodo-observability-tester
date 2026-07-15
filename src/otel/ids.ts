// Trodo run/span identifiers are UUIDv4 strings (matching the trodo-node SDK,
// which mints run_id / span_id via uuidv4). We use the platform crypto UUID
// generator (available in secure contexts incl. localhost).

export function uuid(): string {
  const c = globalThis.crypto
  if (typeof c?.randomUUID === 'function') {
    return c.randomUUID()
  }
  // Fallback: RFC-4122 v4 from getRandomValues.
  const b = new Uint8Array(16)
  c.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0'))
  return `${h[0]}${h[1]}${h[2]}${h[3]}-${h[4]}${h[5]}-${h[6]}${h[7]}-${h[8]}${h[9]}-${h[10]}${h[11]}${h[12]}${h[13]}${h[14]}${h[15]}`
}

/** A short, human-facing id for logs/history rows. */
export function shortId(): string {
  return uuid().slice(0, 8)
}
