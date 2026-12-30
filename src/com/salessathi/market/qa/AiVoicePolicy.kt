package com.salessathi.market.qa

import org.json.JSONObject
import java.text.Normalizer
import java.util.Locale
import kotlin.math.sqrt

/** Pure validation/timing policy only. Does not enable the default-off Native AI service. */
object AiVoicePolicy {
    const val CAP = 300000L
    const val HOLD = 30000L
    const val IDLE = 7000L
    const val GRACE = 20000L
    @JvmField val TOPICS: Set<String> = hashSetOf(
        "product", "price", "stock", "variant", "comparison", "checkout", "delivery", "returns", "support"
    )

    @JvmStatic fun token(r: JSONObject?, route: String, now: Long): Boolean {
        if (r == null || route != r.optString("callId") ||
            !r.optString("token").matches(Regex("auth_tokens/[A-Za-z0-9_-]{12,256}"))) return false
        val s = r.optJSONObject("setup")
        val expires = r.optLong("expiresAt")
        val start = r.optLong("newSessionExpiresAt")
        return s != null && s.optString("model") == "models/gemini-live-1" &&
            expires > now && expires - now <= CAP + 1000 && start > now && start - now <= 31000
    }

    @JvmStatic fun args(f: JSONObject?, shared: Boolean): Boolean {
        if (f == null || !f.optString("id").matches(Regex("[A-Za-z0-9_.:-]{1,256}"))) return false
        val a = f.optJSONObject("args")
        val name = f.optString("name")
        if (name == "end_demo_call" || name == "wait_demo_call") return !f.has("args") || a?.length() == 0
        if (a == null) return false
        if (name == "find_market_products") {
            // Preserve Java String.trim semantics and the existing digit/budget validators.
            val q = SellerSettingsPolicy.digits(Normalizer.normalize(a.optString("query"), Normalizer.Form.NFKC).trim { it <= ' ' })
            val lower = q.lowercase(Locale.ROOT)
            if (lower.matches(Regex(""".*\b(otp|password|pin|address|email|phone|order id)\b.*""")) ||
                lower.contains("পাসওয়ার্ড") || lower.contains("ঠিকানা") || lower.contains("ওটিপি")) return false
            if (q.isEmpty() || q.length > 80 || a.optString("mode") !in setOf("search", "suggest") ||
                !q.matches(Regex("""[\p{L}\p{M}\p{N} _.-]+""")) || q.matches(Regex(".*[0-9]{10,}.*"))) return false
            if (a.keys().asSequence().any { it !in setOf("query", "mode", "maxPrice") }) return false
            val price = a.opt("maxPrice")
            return !a.has("maxPrice") || (price is Number &&
                SellerSettingsPolicy.integer(price.toString(), 1, 100000000) > 0)
        }
        if (name == "remember_public_context" && shared && a.length() == 2 && a.optString("topic") in TOPICS) {
            val x = a.optJSONArray("productIds") ?: return false
            if (x.length() > 3) return false
            val ids = hashSetOf<Long>()
            for (i in 0 until x.length()) {
                val raw = x.opt(i)
                val v = EngagementPolicy.positive(raw)
                if (raw !is Number || v !in 1L..Int.MAX_VALUE.toLong() || !ids.add(v)) return false
            }
            return true
        }
        return false
    }

    @JvmStatic fun pcm(samples: ShortArray, n: Int): ByteArray {
        require(n in 1..samples.size && n <= 16000)
        return ByteArray(n * 2).also { b ->
            for (i in 0 until n) {
                b[2 * i] = samples[i].toByte()
                b[2 * i + 1] = (samples[i].toInt() ushr 8).toByte()
            }
        }
    }

    @JvmStatic fun speech(s: ShortArray, n: Int): Boolean {
        if (n !in 1..s.size) return false
        var sum = 0.0
        for (i in 0 until n) {
            val x = s[i] / 32768.0
            sum += x * x
        }
        return sqrt(sum / n) >= .012
    }

    class Idle {
        private var active = false
        private var protectedBefore = false
        private var last = 0L
        private var lastVoice = Long.MIN_VALUE / 2
        private var lastHold = Long.MIN_VALUE / 2
        private var pending = 0L
        private var hold = 0L
        private var responding = 0L
        private var streak = 0

        @Synchronized fun ready(n: Long) { active = true; last = n }
        @Synchronized fun frame(s: ShortArray, count: Int, n: Long) {
            if (!active) return
            if (speech(s, count)) { if (++streak >= 2) voice(n) } else streak = 0
        }
        private fun voice(n: Long) { last = n; lastVoice = n; pending = n + GRACE; hold = 0 }
        @Synchronized fun provider(n: Long) { if (active) { responding = n + GRACE; last = n } }
        @Synchronized fun interrupt(n: Long) { if (active) { responding = 0; voice(n) } }
        @Synchronized fun complete(n: Long) { if (active) { responding = 0; pending = 0; last = n; streak = 0 } }
        @Synchronized fun hold(n: Long): Boolean {
            if (!active || lastVoice <= lastHold || n - lastVoice > GRACE) return false
            lastHold = lastVoice; hold = n + HOLD; pending = 0; last = n
            return true
        }
        @Synchronized fun expired(n: Long, playing: Boolean, tool: Boolean): Boolean {
            if (!active) return false
            if (playing || tool || n < pending || n < hold || n < responding) {
                protectedBefore = true; last = n; return false
            }
            if (protectedBefore) { protectedBefore = false; last = n }
            return n - last >= IDLE
        }
    }
}
