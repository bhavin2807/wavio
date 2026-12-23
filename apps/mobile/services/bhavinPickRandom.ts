export function flattenPlayableRows<T extends { id: string }>(
  rows: { items: T[] }[],
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    for (const item of row?.items ?? []) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export function pickRandomFromRows<T extends { id: string }>(
  rows: { items: T[] }[],
  opts?: { random?: () => number; excludeIds?: string[] },
): T | null {
  const all = flattenPlayableRows(rows);
  if (all.length === 0) return null;
  const exclude = new Set(opts?.excludeIds ?? []);
  let pool = all.filter((item) => !exclude.has(item.id));
  if (pool.length === 0) pool = all;
  const r = opts?.random ? opts.random() : Math.random();
  const safe = Number.isFinite(r) ? Math.min(0.999999, Math.max(0, r)) : 0;
  return pool[Math.floor(safe * pool.length)] ?? null;
}
