export interface BhavinCrossfadeVolumeInput {
  /** Volume from ReplayGain / normalisation, before the fade gain. */
  baseVolume: number;
  positionSec: number;
  durationSec: number;
  fadeSec: number;
  /** Default true: fade the first `fadeSec` seconds of the track in. */
  fadeIn?: boolean;
  /** Fade the last `fadeSec` seconds of the track out. */
  fadeOut?: boolean;
}

/**
 * Smooth fade-out at the end of a track and fade-in at the start of the next
 * one (the queue's sweet-fade / crossfade setting). Pure and deterministic so
 * the native 250 ms status tick can call it on every update.
 */
export function bhavinCrossfadeVolume(
  input: BhavinCrossfadeVolumeInput,
): number {
  const base = Number.isFinite(input.baseVolume)
    ? Math.max(0, input.baseVolume)
    : 1;
  const fadeSec = Number.isFinite(input.fadeSec)
    ? Math.max(0, input.fadeSec)
    : 0;
  const durationSec = Number.isFinite(input.durationSec)
    ? input.durationSec
    : 0;
  const positionSec = Number.isFinite(input.positionSec)
    ? Math.max(0, input.positionSec)
    : 0;
  if (fadeSec <= 0 || durationSec <= 0) return base;

  let gain = 1;
  if (input.fadeIn !== false && positionSec < fadeSec) {
    gain = Math.min(gain, Math.max(0, positionSec / fadeSec));
  }
  if (input.fadeOut) {
    const remaining = durationSec - positionSec;
    if (remaining < fadeSec) {
      gain = Math.min(gain, Math.max(0, remaining / fadeSec));
    }
  }
  const clamped = Math.max(0, Math.min(1, gain));
  const smooth = clamped * clamped * (3 - 2 * clamped);
  return Math.round(base * smooth * 1000) / 1000;
}
