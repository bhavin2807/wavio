package expo.modules.bhavindsp

import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import android.media.audiofx.Virtualizer
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Symfonium-grade native Android hardware DSP engine:
 * 10-band graphic EQ mapped dynamically to device hardware bands + BassBoost +
 * 3D Virtualizer + LoudnessEnhancer preamp on global audio session 0.
 */
class BhavinDspModule : Module() {
  private var equalizer: Equalizer? = null
  private var bassBoost: BassBoost? = null
  private var virtualizer: Virtualizer? = null
  private var loudness: LoudnessEnhancer? = null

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

  override fun definition() = ModuleDefinition {
    Name("BhavinDsp")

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
        true
      } catch (_: Throwable) {
        false
      }
    }

    Function("releaseDsp") {
      try {
        equalizer?.release()
        bassBoost?.release()
        virtualizer?.release()
        loudness?.release()
      } catch (_: Throwable) {
      } finally {
        equalizer = null
        bassBoost = null
        virtualizer = null
        loudness = null
      }
    }

    OnDestroy {
      try {
        equalizer?.release()
        bassBoost?.release()
        virtualizer?.release()
        loudness?.release()
      } catch (_: Throwable) {
      }
    }
  }
}
