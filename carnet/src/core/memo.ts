/**
 * Results of the views kept until the workspace changes (its `version`): a page that renders ten
 * times between two changes parses the files once. Callers must not mutate what they get.
 */
const caches = new WeakMap<object, { version: number; values: Map<string, unknown> }>();

export function memo<T>(ws: object, key: string, compute: () => T): T {
  const version = (ws as { version?: unknown }).version;
  if (typeof version !== "number") return compute();
  let c = caches.get(ws);
  if (!c || c.version !== version) {
    c = { version, values: new Map() };
    caches.set(ws, c);
  }
  if (c.values.has(key)) return c.values.get(key) as T;
  const value = compute();
  c.values.set(key, value);
  return value;
}
