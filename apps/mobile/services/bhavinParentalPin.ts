// Local parental-control PIN. Only a salted one-way hash is stored, never the PIN.
const PIN_SALT = "bhavin-parental-v1";

export function isValidParentalPin(pin: string): boolean {
  return /^\d{4,6}$/.test((pin ?? "").trim());
}

export function hashParentalPin(pin: string): string {
  const raw = `${PIN_SALT}:${(pin ?? "").trim()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < raw.length; i += 1) {
    const c = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i * 7), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(36)}.${h2.toString(36)}`;
}

export function verifyParentalPin(pin: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (!isValidParentalPin(pin)) return false;
  return hashParentalPin(pin) === storedHash;
}

export function isAdultChannelText(text: string): boolean {
  return /\b(adult|xxx|18\+|porn|erotic)\b/i.test(text ?? "");
}
