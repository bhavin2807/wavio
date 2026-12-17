import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

export type BhavinAudioOutputKind =
  | "usb_dac"
  | "bluetooth"
  | "wired"
  | "speaker";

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

/** Symfonium-inspired AutoEQ Headphone/IEM/Speaker & Indian Audiophile DSP library (36 profiles) */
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
    tag: "Indian",
    bands: [4.5, 5.0, 3.5, 1.0, 0, 0.5, 2.0, 3.0, 2.5, 2.0],
    bassBoost: 55,
    virtualizer: 25,
    preampDb: 2.5,
  },
  {
    id: "gujarati_vocal",
    name: "Gujarati & Vocals",
    tag: "Indian",
    bands: [-1.0, 0, 1.0, 2.0, 3.0, 3.5, 3.0, 2.0, 1.5, 1.0],
    bassBoost: 10,
    virtualizer: 20,
    preampDb: 2.0,
  },
  {
    id: "sufi",
    name: "Sufi & Unplugged",
    tag: "Indian",
    bands: [1.0, 1.5, 2.0, 1.5, 1.0, 1.5, 2.5, 2.0, 2.5, 3.0],
    bassBoost: 10,
    virtualizer: 35,
    preampDb: 1.5,
  },
  {
    id: "classical",
    name: "Indian Classical / Raga",
    tag: "Indian",
    bands: [0.5, 1.0, 1.5, 1.0, 0.5, 1.0, 2.0, 3.0, 3.5, 3.0],
    bassBoost: 0,
    virtualizer: 30,
    preampDb: 1.0,
  },
  {
    id: "bhakti",
    name: "Bhakti & Bhagavad Gita",
    tag: "Voice",
    bands: [-1.5, -0.5, 1.0, 2.5, 3.5, 4.0, 3.0, 1.5, 0.5, 0],
    bassBoost: 0,
    virtualizer: 15,
    preampDb: 2.5,
  },
  {
    id: "harman",
    name: "Harman Target 2019",
    tag: "AutoEQ",
    bands: [3.0, 3.5, 2.0, 0.5, -0.5, 0, 1.5, 3.0, 2.0, 1.0],
    bassBoost: 20,
    virtualizer: 10,
    preampDb: 1.5,
  },
  {
    id: "oratory_ief",
    name: "IEF Neutral + Sub-Bass",
    tag: "AutoEQ",
    bands: [3.5, 2.5, 0.5, 0, 0, 0.5, 1.5, 2.0, 1.5, 1.0],
    bassBoost: 15,
    virtualizer: 10,
    preampDb: 1.5,
  },
  {
    id: "xm5",
    name: "Sony WH-1000XM5",
    tag: "Sony",
    bands: [-2.0, -3.0, -2.5, -1.0, 0.5, 1.0, 2.5, 3.5, 3.0, 2.0],
    bassBoost: 0,
    virtualizer: 15,
    preampDb: 2.0,
  },
  {
    id: "xm4",
    name: "Sony WH-1000XM4",
    tag: "Sony",
    bands: [-3.0, -4.0, -3.5, -1.5, 0.5, 1.5, 3.0, 3.5, 2.5, 2.0],
    bassBoost: 0,
    virtualizer: 15,
    preampDb: 2.0,
  },
  {
    id: "wf_xm5",
    name: "Sony WF-1000XM5",
    tag: "Sony",
    bands: [1.0, 0, -1.5, -1.0, 0.5, 1.0, 2.0, 3.0, 2.5, 2.0],
    bassBoost: 10,
    virtualizer: 15,
    preampDb: 1.5,
  },
  {
    id: "airpods_pro2",
    name: "AirPods Pro 2",
    tag: "Apple",
    bands: [1.5, 2.0, 1.0, 0, 0, 0.5, 1.5, 2.0, 2.5, 2.0],
    bassBoost: 15,
    virtualizer: 20,
    preampDb: 1.5,
  },
  {
    id: "airpods_max",
    name: "AirPods Max",
    tag: "Apple",
    bands: [1.0, 0.5, -1.0, -0.5, 0.5, 1.5, 2.5, 3.0, 2.0, 1.5],
    bassBoost: 10,
    virtualizer: 20,
    preampDb: 1.5,
  },
  {
    id: "bose_qcu",
    name: "Bose QuietComfort Ultra",
    tag: "Bose",
    bands: [-1.5, -2.5, -2.0, -0.5, 0.5, 1.5, 2.5, 3.0, 2.5, 2.0],
    bassBoost: 5,
    virtualizer: 15,
    preampDb: 1.5,
  },
  {
    id: "bose_qc45",
    name: "Bose QC45",
    tag: "Bose",
    bands: [1.5, 1.0, -0.5, 0, 0.5, 1.0, 1.5, 0.5, -1.5, 1.0],
    bassBoost: 10,
    virtualizer: 15,
    preampDb: 1.5,
  },
  {
    id: "buds2_pro",
    name: "Samsung Galaxy Buds2 Pro",
    tag: "Samsung",
    bands: [1.0, 0.5, -0.5, 0, 0.5, 0, -1.0, -1.5, 0.5, 1.0],
    bassBoost: 10,
    virtualizer: 15,
    preampDb: 1.0,
  },
  {
    id: "buds3_pro",
    name: "Samsung Galaxy Buds3 Pro",
    tag: "Samsung",
    bands: [1.5, 0.5, -1.0, -0.5, 0.5, 1.0, 1.5, 1.0, 0.5, 1.0],
    bassBoost: 10,
    virtualizer: 15,
    preampDb: 1.5,
  },
  {
    id: "nothing_ear",
    name: "Nothing Ear (2024)",
    tag: "AutoEQ",
    bands: [0.5, -1.0, -1.5, -0.5, 0.5, 1.0, 1.5, 2.0, 1.5, 1.0],
    bassBoost: 10,
    virtualizer: 15,
    preampDb: 1.5,
  },
  {
    id: "hd600",
    name: "Sennheiser HD 600",
    tag: "Hi-Fi",
    bands: [4.5, 3.0, 1.0, -0.5, 0, 0, -0.5, 0, 1.5, 2.0],
    bassBoost: 20,
    virtualizer: 15,
    preampDb: 2.0,
  },
  {
    id: "hd650",
    name: "Sennheiser HD 650 / 6XX",
    tag: "Hi-Fi",
    bands: [4.5, 2.5, 0, -1.0, 0, 0.5, 1.0, 1.5, 2.0, 2.5],
    bassBoost: 20,
    virtualizer: 15,
    preampDb: 2.0,
  },
  {
    id: "hd800s",
    name: "Sennheiser HD 800S",
    tag: "Hi-Fi",
    bands: [4.0, 3.0, 1.5, 0, 0.5, 0.5, 1.5, -2.5, -1.5, 0.5],
    bassBoost: 15,
    virtualizer: 10,
    preampDb: 2.0,
  },
  {
    id: "momentum4",
    name: "Sennheiser Momentum 4",
    tag: "AutoEQ",
    bands: [-2.0, -3.0, -2.0, -0.5, 0.5, 1.0, 2.0, 2.5, 2.0, 1.5],
    bassBoost: 0,
    virtualizer: 15,
    preampDb: 1.5,
  },
  {
    id: "sundara",
    name: "HiFiMAN Sundara",
    tag: "Planar",
    bands: [4.0, 2.5, 0.5, 0, 0, 0.5, 2.0, -0.5, -1.0, 0.5],
    bassBoost: 20,
    virtualizer: 15,
    preampDb: 2.0,
  },
  {
    id: "ananda",
    name: "HiFiMAN Ananda",
    tag: "Planar",
    bands: [3.5, 2.0, 0.5, 0, 0.5, 0.5, 2.0, 0, -1.5, 0.5],
    bassBoost: 15,
    virtualizer: 15,
    preampDb: 2.0,
  },
  {
    id: "dt770",
    name: "Beyerdynamic DT 770 Pro",
    tag: "Studio",
    bands: [2.5, 1.5, 0, -1.5, 1.5, 0.5, 1.5, -2.0, -4.0, -1.0],
    bassBoost: 15,
    virtualizer: 10,
    preampDb: 1.5,
  },
  {
    id: "dt990",
    name: "Beyerdynamic DT 990 Pro",
    tag: "Studio",
    bands: [3.5, 2.0, -1.5, -2.0, 0.5, 1.0, 1.5, -2.5, -5.0, -2.0],
    bassBoost: 15,
    virtualizer: 10,
    preampDb: 1.5,
  },
  {
    id: "m50x",
    name: "Audio-Technica ATH-M50x",
    tag: "Studio",
    bands: [1.5, 0.5, -1.5, -1.0, 1.5, 1.0, 0.5, -1.0, 1.0, 1.5],
    bassBoost: 10,
    virtualizer: 15,
    preampDb: 1.5,
  },
  {
    id: "moondrop_chu2",
    name: "Moondrop Chu II",
    tag: "IEM",
    bands: [1.5, 1.0, 0, 0, 0, 0.5, 1.0, 0.5, -1.0, 1.0],
    bassBoost: 10,
    virtualizer: 10,
    preampDb: 1.0,
  },
  {
    id: "moondrop_blessing3",
    name: "Moondrop Blessing 3",
    tag: "IEM",
    bands: [3.0, 2.0, 0.5, 0, 0, 0, 0.5, 0, -0.5, 0.5],
    bassBoost: 15,
    virtualizer: 10,
    preampDb: 1.5,
  },
  {
    id: "shure_se215",
    name: "Shure SE215",
    tag: "IEM",
    bands: [1.0, -1.5, -2.0, -1.0, 0.5, 1.5, 3.0, 4.0, 4.5, 3.5],
    bassBoost: 5,
    virtualizer: 15,
    preampDb: 2.0,
  },
  {
    id: "jbl_speaker",
    name: "JBL Charge / Flip",
    tag: "Speaker",
    bands: [3.0, 2.5, 0.5, -1.0, 0.5, 1.0, 2.0, 2.5, 2.0, 1.5],
    bassBoost: 35,
    virtualizer: 30,
    preampDb: 2.5,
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
    id: "dolby_cinema",
    name: "Dolby Cinema 4K",
    tag: "Movies",
    bands: [4.0, 3.5, 2.0, 0.5, 1.5, 2.5, 3.0, 2.5, 2.0, 1.5],
    bassBoost: 45,
    virtualizer: 55,
    preampDb: 3.0,
  },
  {
    id: "phone_speaker",
    name: "Phone Speaker Clarity",
    tag: "Speaker",
    bands: [-2.0, 0, 2.0, 2.5, 2.0, 1.5, 2.5, 3.0, 2.0, 1.0],
    bassBoost: 20,
    virtualizer: 25,
    preampDb: 3.5,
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
  getActiveAudioOutput?(): { type?: string; name?: string };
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

export function getActiveBhavinAudioOutput(): {
  type: BhavinAudioOutputKind;
  name: string;
} {
  try {
    const res = Native?.getActiveAudioOutput?.();
    const t = res?.type;
    if (
      t === "usb_dac" ||
      t === "bluetooth" ||
      t === "wired" ||
      t === "speaker"
    ) {
      return { type: t, name: res?.name || t };
    }
  } catch {}
  return { type: "speaker", name: "Phone Speaker" };
}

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
