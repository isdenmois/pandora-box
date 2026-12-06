/**
 * Row ids are UUIDv7: the first 48 bits are the creation time, so a plain `ORDER BY id` is also
 * creation order. Bun keeps the same-millisecond counter monotonic, which `randomUUID` cannot.
 */
export const newId = (): string => Bun.randomUUIDv7()
