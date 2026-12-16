import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

export interface BhavinDspPreset {
  id: string;
  name: string;
  tag: string;
  /** 10-band EQ in dB: 31, 62, 125, 250, 500, 1k, 2k, 4k, 8k, 16k Hz */
  bands: number[];
  bassBoost: number;
  virtualizer: number;
  preampDb: number;
}

export const BHAVIN_EQ_LABELS = [
  "31",
  "62",
  "125",
  "250",
  "500",
  "1k",
  "2k",
  "4k",
  "8k",
  "16k",
] as const;

/** Symfonium-inspired AutoEQ & Audiophile DSP presets */
export const BHAVIN_DSP_PRESETS: BhavinDspPreset[] = [
  {
    id: "flat",
    name: "Bit-Perfect Flat",
    tag: "Pure DAC",
    bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bassBoost: 0,
    virtualizer: 0,
    preampDb: 0,
  },
  {
    id: "audiophile",
    name: "Audiophile Hi-Res",
    tag: "Reference",
    bands: [1.5, 2.0, 1.0, 0, 0.5, 0.5, 1.5, 2.5, 3.0, 2.5],
    bassBoost: 15,
    virtualizer: 15,
    preampDb: 1.5,
  },
  {
    id: "bollywood_bass",
    name: "Bollywood Bass",
    tag: "Punchy",
    bands: [4.5, 5.0, 3.5, 1.0, 0, 0.5, 2.0, 3.0, 2.5, 2.0],
    bassBoost: 55,
    virtualizer: 25,
    preampDb: 2.5,
  },
  {
    id: "gujarati_vocal",
    name: "Gujarati & Vocals",
    tag: "Crystal",
    bands: [-1.0, 0, 1.0, 2.0, 3.0, 3.5, 3.0, 2.0, 1.5, 1.0],
    bassBoost: 10,
    virtualizer: 20,
    preampDb: 2.0,
  },
  {
    id: "harman",
    name: "Harman Target",
    tag: "AutoEQ",
    bands: [3.0, 3.5, 2.0, 0.5, -0.5, 0, 1.5, 3.0, 2.0, 1.0],
    bassBoost: 20,
    virtualizer: 10,
    preampDb: 1.5,
  },
  {
    id: "xm5",
    name: "Sony WH-1000XM5",
    tag: "AutoEQ",
    bands: [-2.0, -3.0, -2.5, -1.0, 0.5, 1.0, 2.5, 3.5, 3.0, 2.0],
    bassBoost: 0,
    virtualizer: 15,
    preampDb: 2.0,
  },
  {
    id: "airpods",
    name: "AirPods Pro 2",
    tag: "AutoEQ",
    bands: [1.5, 2.0, 1.0, 0, 0, 0.5, 1.5, 2.0, 2.5, 2.0],
    bassBoost: 15,
    virtualizer: 20,
    preampDb: 1.5,
  },
  {
    id: "car_audio",
    name: "Car Audio Punch",
    tag: "Driving",
    bands: [5.0, 4.5, 2.5, -1.0, 0, 1.5, 3.0, 4.0, 3.5, 3.0],
    bassBoost: 65,
    virtualizer: 30,
    preampDb: 3.5,
  },
  {
    id: "sufi",
    name: "Sufi & Unplugged",
    tag: "Acoustic",
    bands: [1.0, 1.5, 2.0, 1.5, 1.0, 1.5, 2.5, 2.0, 2.5, 3.0],
    bassBoost: 10,
    virtualizer: 35,
    preampDb: 1.5,
  },
  {
    id: "classical",
    name: "Indian Classical / Raga",
    tag: "Strings",
    bands: [0.5, 1.0, 1.5, 1.0, 0.5, 1.0, 2.0, 3.0, 3.5, 3.0],
    bassBoost: 0,
    virtualizer: 30,
    preampDb: 1.0,
  },
  {
    id: "night",
    name: "Late Night Warm",
    tag: "Soft",
    bands: [2.5, 2.0, 1.5, 0.5, 0, -0.5, -1.0, -1.5, -2.0, -2.0],
    bassBoost: 20,
    virtualizer: 10,
    preampDb: 0,
  },
];

type BhavinDspNative = {
  applyDsp?(
    enabled: boolean,
    bandsDb: number[],
    bassPct: number,
    virtPct: number,
    preampDb: number,
  ): boolean;
  releaseDsp?(): void;
};

const Native =
  Platform.OS === "android"
    ? requireOptionalNativeModule<BhavinDspNative>("BhavinDsp")
    : null;

export const isBhavinDspAvailable = (): boolean => Native != null;

export function applyBhavinDsp(opts: {
  enabled: boolean;
  bands: number[];
  bassBoost: number;
  virtualizer: number;
  preampDb: number;
}): boolean {
  try {
    return (
      Native?.applyDsp?.(
        opts.enabled,
        opts.bands,
        opts.bassBoost,
        opts.virtualizer,
        opts.preampDb,
      ) ?? false
    );
  } catch {
    return false;
  }
}
