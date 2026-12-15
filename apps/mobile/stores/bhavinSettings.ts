import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { zustandStorage } from "@/config/storage";
import createSelectors from "@/utils/createSelectors";

export type BhavinAudioOutputMode = "pcm_32_192" | "hires_flac";

interface BhavinSettingsStore {
  /** True 32-bit / 192 kHz lossless PCM vs 24-bit/192kHz lossless FLAC */
  audioOutputMode: BhavinAudioOutputMode;
  /** Default YouTube video playback to Max Quality (4K / 1440p / 1080p) */
  videoMaxQuality: boolean;
  /** Stretch video edge-to-edge ignoring camera punch-hole/notch by default */
  videoStretchDefault: boolean;
  /** Run ±20ms acoustic FFT cross-correlation sync for 100% audio/video lock */
  videoAutoAcousticSync: boolean;
  /** Bluetooth / DAC audio output latency lead in milliseconds */
  btSyncLeadMs: number;
  setAudioOutputMode: (mode: BhavinAudioOutputMode) => void;
  setVideoMaxQuality: (enabled: boolean) => void;
  setVideoStretchDefault: (enabled: boolean) => void;
  setVideoAutoAcousticSync: (enabled: boolean) => void;
  setBtSyncLeadMs: (ms: number) => void;
}

const useBhavinSettingsBase = create<BhavinSettingsStore>()(
  persist(
    (set) => ({
      audioOutputMode: "pcm_32_192",
      videoMaxQuality: true,
      videoStretchDefault: true,
      videoAutoAcousticSync: true,
      btSyncLeadMs: 180,
      setAudioOutputMode: (audioOutputMode) => set({ audioOutputMode }),
      setVideoMaxQuality: (videoMaxQuality) => set({ videoMaxQuality }),
      setVideoStretchDefault: (videoStretchDefault) =>
        set({ videoStretchDefault }),
      setVideoAutoAcousticSync: (videoAutoAcousticSync) =>
        set({ videoAutoAcousticSync }),
      setBtSyncLeadMs: (btSyncLeadMs) => set({ btSyncLeadMs }),
    }),
    {
      name: "bhavinSettingsStore",
      storage: createJSONStorage(() => zustandStorage),
    },
  ),
);

const useBhavinSettings = createSelectors(useBhavinSettingsBase);

export { useBhavinSettingsBase };
export default useBhavinSettings;
