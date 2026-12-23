export function parseChannelNumber(input: string): number | null {
  const trimmed = (input ?? "").trim().replace(/^#/, "");
  if (!/^\d{1,6}$/.test(trimmed)) return null;
  const n = Number.parseInt(trimmed, 10);
  return n > 0 ? n : null;
}

export function findChannelByNumber<T extends { num: number }>(
  channels: T[],
  input: string,
): T | null {
  const n = parseChannelNumber(input);
  if (n === null) return null;
  return channels.find((c) => c.num === n) ?? null;
}
