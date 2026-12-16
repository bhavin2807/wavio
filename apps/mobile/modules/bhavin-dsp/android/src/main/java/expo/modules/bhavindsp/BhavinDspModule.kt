package expo.modules.bhavindsp

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.audiofx.BassBoost
import android.media.audiofx.DynamicsProcessing
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import android.media.audiofx.Virtualizer
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Symfonium-grade native Android hardware DSP engine:
 * - 10-band graphic EQ mapped dynamically to device hardware bands
 * - Hardware BassBoost + 3D Virtualizer/Crossfeed + LoudnessEnhancer preamp
 * - Soft-clipping DynamicsProcessing Limiter (Android 9+)
 * - Real-time active audio output detector (USB DAC / Bluetooth / Wired / Speaker)
 */
class BhavinDspModule : Module() {
  private var equalizer: Equalizer? = null
  private var bassBoost: BassBoost? = null
  private var virtualizer: Virtualizer? = null
  private var loudness: LoudnessEnhancer? = null
  private var dynamics: DynamicsProcessing? = null

  private val tenBandFreqsHz = doubleArrayOf(
    31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0
  )

  private fun ensureInitialized() {
    if (equalizer == null) {
      try {
        equalizer = Equalizer(0, 0)
      } catch (_: Throwable) {
      }
    }
    if (bassBoost == null) {
      try {
        bassBoost = BassBoost(0, 0)
      } catch (_: Throwable) {
      }
    }
    if (virtualizer == null) {
      try {
        virtualizer = Virtualizer(0, 0)
      } catch (_: Throwable) {
      }
    }
    if (loudness == null) {
      try {
        loudness = LoudnessEnhancer(0)
      } catch (_: Throwable) {
      }
    }
    if (dynamics == null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      try {
        val cfg = DynamicsProcessing.Config.Builder(
          DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION,
          2,
          false, 0,
          false, 0,
          false, 0,
          true
        ).build()
        dynamics = DynamicsProcessing(0, 0, cfg).apply {
          val limiter = DynamicsProcessing.Limiter(
            true,
            true,
            0,
            2.0f,
            60.0f,
            4.0f,
            -1.0f,
            0.0f
          )
          setLimiterAllChannelsTo(limiter)
        }
      } catch (_: Throwable) {
      }
    }
  }

  private fun sampleTenBandDb(freqHz: Double, bandsDb: List<Double>): Double {
    if (bandsDb.isEmpty()) return 0.0
    var bestIdx = 0
    var bestDist = Double.MAX_VALUE
    for (i in tenBandFreqsHz.indices) {
      if (i >= bandsDb.size) break
      val d = abs(tenBandFreqsHz[i] - freqHz)
      if (d < bestDist) {
        bestDist = d
        bestIdx = i
      }
    }
    return bandsDb[bestIdx]
  }

  private fun detectActiveAudioOutput(): Map<String, String> {
    try {
      val ctx = appContext.reactContext ?: return mapOf("type" to "speaker", "name" to "Phone Speaker")
      val am = ctx.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        ?: return mapOf("type" to "speaker", "name" to "Phone Speaker")
      val devices = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
      for (d in devices) {
        if (d.type == AudioDeviceInfo.TYPE_USB_DEVICE || d.type == AudioDeviceInfo.TYPE_USB_HEADSET) {
          val label = d.productName?.toString()?.takeIf { it.isNotBlank() } ?: "USB-C DAC"
          return mapOf("type" to "usb_dac", "name" to label)
        }
      }
      for (d in devices) {
        val isBle = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
          (d.type == AudioDeviceInfo.TYPE_BLE_HEADSET || d.type == AudioDeviceInfo.TYPE_BLE_SPEAKER)
        if (d.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || isBle) {
          val label = d.productName?.toString()?.takeIf { it.isNotBlank() } ?: "Bluetooth Audio"
          return mapOf("type" to "bluetooth", "name" to label)
        }
      }
      for (d in devices) {
        if (d.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || d.type == AudioDeviceInfo.TYPE_WIRED_HEADSET) {
          val label = d.productName?.toString()?.takeIf { it.isNotBlank() } ?: "Wired Headphones"
          return mapOf("type" to "wired", "name" to label)
        }
      }
    } catch (_: Throwable) {
    }
    return mapOf("type" to "speaker", "name" to "Phone Speaker")
  }

  private fun releaseAll() {
    try {
      equalizer?.release()
      bassBoost?.release()
      virtualizer?.release()
      loudness?.release()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        dynamics?.release()
      }
    } catch (_: Throwable) {
    } finally {
      equalizer = null
      bassBoost = null
      virtualizer = null
      loudness = null
      dynamics = null
    }
  }

  override fun definition() = ModuleDefinition {
    Name("BhavinDsp")

    Function("getActiveAudioOutput") {
      detectActiveAudioOutput()
    }

    Function("applyDsp") { enabled: Boolean, bandsDb: List<Double>, bassPct: Int, virtPct: Int, preampDb: Double ->
      try {
        ensureInitialized()
        equalizer?.let { eq ->
          eq.enabled = enabled
          if (enabled) {
            val range = eq.bandLevelRange
            val minMb = range?.getOrNull(0)?.toInt() ?: -1500
            val maxMb = range?.getOrNull(1)?.toInt() ?: 1500
            val count = eq.numberOfBands.toInt()
            for (b in 0 until count) {
              val centerHz = eq.getCenterFreq(b.toShort()) / 1000.0
              val targetDb = sampleTenBandDb(centerHz, bandsDb)
              val mb = (targetDb * 100.0).roundToInt().coerceIn(minMb, maxMb)
              eq.setBandLevel(b.toShort(), mb.toShort())
            }
          }
        }
        bassBoost?.let { bb ->
          val active = enabled && bassPct > 0
          bb.enabled = active
          if (active && bb.strengthSupported) {
            bb.setStrength((bassPct.coerceIn(0, 100) * 10).toShort())
          }
        }
        virtualizer?.let { vz ->
          val active = enabled && virtPct > 0
          vz.enabled = active
          if (active && vz.strengthSupported) {
            vz.setStrength((virtPct.coerceIn(0, 100) * 10).toShort())
          }
        }
        loudness?.let { le ->
          val active = enabled && preampDb > 0.1
          le.enabled = active
          if (active) {
            le.setTargetGain((preampDb.coerceIn(0.0, 12.0) * 100.0).roundToInt())
          }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          dynamics?.let { dp ->
            dp.enabled = enabled && preampDb > 0.1
          }
        }
        true
      } catch (_: Throwable) {
        false
      }
    }

    Function("releaseDsp") {
      releaseAll()
    }

    OnDestroy {
      releaseAll()
    }
  }
}
