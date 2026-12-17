const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const {
  withAndroidManifest,
  withAndroidStyles,
  withDangerousMod,
  withMainActivity,
} = require("expo/config-plugins");

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

// Generate a clean 320x180 emerald-dark gradient Android TV Leanback banner PNG
function generateTvBannerPng() {
  const width = 320;
  const height = 180;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const p = rowStart + 1 + x * 4;
      const fx = x / width;
      const fy = y / height;
      // Sleek dark slate to emerald diagonal wave gradient
      const glow = Math.max(
        0,
        1 - Math.hypot((fx - 0.5) * 1.4, (fy - 0.5) * 1.8),
      );
      const r = Math.min(255, Math.round(14 + glow * 16));
      const g = Math.min(255, Math.round(18 + glow * 175));
      const b = Math.min(255, Math.round(26 + glow * 115));
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const withAndroidTv = (config) => {
  config = withAndroidStyles(config, (cfg) => {
    const styles = cfg.modResults.resources.style ?? [];
    for (const st of styles) {
      if (st?.$?.name === "AppTheme") {
        st.item = st.item ?? [];
        const hasCutout = st.item.some(
          (i) => i?.$?.name === "android:windowLayoutInDisplayCutoutMode",
        );
        if (!hasCutout) {
          st.item.push({
            $: { name: "android:windowLayoutInDisplayCutoutMode" },
            _: "shortEdges",
          });
        }
      }
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    "android",
    async (cfg) => {
      const dir = path.join(
        cfg.modRequest.platformProjectRoot,
        "app/src/main/res/drawable-xhdpi",
      );
      fs.mkdirSync(dir, { recursive: true });
      const customBanner = path.join(
        cfg.modRequest.projectRoot,
        "assets/images/tv-banner.png",
      );
      if (fs.existsSync(customBanner)) {
        fs.copyFileSync(customBanner, path.join(dir, "tv_banner.png"));
      } else {
        fs.writeFileSync(
          path.join(dir, "tv_banner.png"),
          generateTvBannerPng(),
        );
      }
      return cfg;
    },
  ]);

  config = withMainActivity(config, (cfg) => {
    let src = cfg.modResults.contents || "";
    if (!src.includes("BhavinTvRemoteHelper")) {
      const hook = `
  override fun onResume() {
    super.onResume()
    expo.modules.bhavinplayer.BhavinTvRemoteHelper.attachIfTv(this)
  }

  override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
    if (expo.modules.bhavinplayer.BhavinTvRemoteHelper.handleKeyEvent(this, event)) {
      return true
    }
    return super.dispatchKeyEvent(event)
  }
}
`;
      const lastBrace = src.lastIndexOf("}");
      if (lastBrace !== -1) {
        src = src.slice(0, lastBrace) + hook;
      }
      cfg.modResults.contents = src;
    }
    return cfg;
  });

  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest["uses-feature"] = manifest["uses-feature"] ?? [];
    const ensureFeature = (name) => {
      const exists = manifest["uses-feature"].some(
        (f) => f?.$?.["android:name"] === name,
      );
      if (!exists) {
        manifest["uses-feature"].push({
          $: { "android:name": name, "android:required": "false" },
        });
      }
    };
    ensureFeature("android.software.leanback");
    ensureFeature("android.hardware.touchscreen");
    ensureFeature("android.hardware.microphone");
    ensureFeature("android.hardware.camera");
    ensureFeature("android.hardware.location.gps");
    ensureFeature("android.hardware.telephony");
    ensureFeature("android.hardware.bluetooth");

    const app = manifest.application?.[0];
    if (app) {
      app.$ = app.$ ?? {};
      app.$["android:banner"] = "@drawable/tv_banner";
      const mainActivity = (app.activity ?? []).find(
        (a) =>
          a?.$?.["android:name"] === ".MainActivity" ||
          a?.$?.["android:name"]?.endsWith(".MainActivity"),
      );
      if (mainActivity) {
        mainActivity.$ = mainActivity.$ ?? {};
        // Enable native Android System Picture-in-Picture (PiP) for IPTV & 4K Cinema
        mainActivity.$["android:supportsPictureInPicture"] = "true";
        const existingCfg = mainActivity.$["android:configChanges"] ?? "";
        const requiredCfg = [
          "keyboard",
          "keyboardHidden",
          "orientation",
          "screenLayout",
          "screenSize",
          "smallestScreenSize",
          "uiMode",
        ];
        const cfgSet = new Set(
          existingCfg
            .split("|")
            .map((s) => s.trim())
            .filter(Boolean),
        );
        for (const item of requiredCfg) cfgSet.add(item);
        mainActivity.$["android:configChanges"] = Array.from(cfgSet).join("|");

        const filters = mainActivity["intent-filter"] ?? [];
        const launcherFilter = filters.find((f) =>
          (f.category ?? []).some(
            (c) =>
              c?.$?.["android:name"] === "android.intent.category.LAUNCHER",
          ),
        );
        if (launcherFilter) {
          launcherFilter.category = launcherFilter.category ?? [];
          const hasLeanback = launcherFilter.category.some(
            (c) =>
              c?.$?.["android:name"] ===
              "android.intent.category.LEANBACK_LAUNCHER",
          );
          if (!hasLeanback) {
            launcherFilter.category.push({
              $: {
                "android:name": "android.intent.category.LEANBACK_LAUNCHER",
              },
            });
          }
        }
      }
    }
    return cfg;
  });
};

module.exports = withAndroidTv;
