package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.time.Instant
import java.time.OffsetDateTime

/** Server-created AI order draft, not permission to place an order. */
object DraftPolicy {
    private val numberFields = arrayOf("id", "quantity", "price")
    private val variantFields = arrayOf("variant_family", "variant_size", "variant_color")
    private val formFields = arrayOf("delivery_address", "delivery_fee_quote", "preview_ack", "coupon_code", "coupon_revision", "discount_quote")
    @JvmStatic fun valid(d: JSONObject?, now: Instant): Boolean {
        if (d == null || d.optString("status") != "pending" || EngagementPolicy.positive(d.opt("id")) <= 0) return false
        try { if (!OffsetDateTime.parse(d.optString("expires_at")).toInstant().isAfter(now)) return false }
        catch (_: Exception) { return false }
        val a = d.optJSONArray("items") ?: return false
        if (a.length() !in 1..3) return false
        val ids = hashSetOf<Long>()
        var total = 0L
        return try {
            for (i in 0 until a.length()) {
                val x = a.optJSONObject(i) ?: return false
                val id = EngagementPolicy.positive(x.opt("id"))
                val q = EngagementPolicy.positive(x.opt("quantity"))
                val p = EngagementPolicy.positive(x.opt("price"))
                if (id !in 1L..Int.MAX_VALUE.toLong() || q !in 1L..99L || p < 1 || !ids.add(id)) return false
                total = Math.addExact(total, Math.multiplyExact(p, q))
            }
            total == EngagementPolicy.positive(d.opt("subtotal"))
        } catch (_: Exception) { false }
    }
    @JvmStatic fun selection(d: JSONObject): LinkedHashMap<Long, Int> {
        val result = linkedMapOf<Long, Int>()
        val a = requireNotNull(d.optJSONArray("items"))
        for (i in 0 until a.length()) {
            val x = requireNotNull(a.optJSONObject(i))
            result[x.optLong("id")] = x.optInt("quantity")
        }
        return result
    }
    @JvmStatic fun same(a: JSONObject?, b: JSONObject?): Boolean =
        a != null && b != null && a.optLong("id") == b.optLong("id") && a.optLong("subtotal") == b.optLong("subtotal") &&
            sameLines(a.optJSONArray("items"), b.optJSONArray("items"))
    @JvmStatic fun sameLines(a: JSONArray?, b: JSONArray?): Boolean {
        if (a == null || b == null || a.length() != b.length()) return false
        for (i in 0 until a.length()) {
            val x = a.optJSONObject(i) ?: return false
            val y = b.optJSONObject(i) ?: return false
            if (numberFields.any { EngagementPolicy.positive(x.opt(it)) <= 0 || EngagementPolicy.positive(x.opt(it)) != EngagementPolicy.positive(y.opt(it)) }) return false
            if (variantFields.any { (if (x.isNull(it)) null else x.optString(it)) != (if (y.isNull(it)) null else y.optString(it)) }) return false
        }
        return true
    }
    @JvmStatic fun find(m: JSONArray?, id: Long): JSONObject? {
        if (m != null) for (i in 0 until m.length()) {
            val x = m.optJSONObject(i)
            if (x != null && x.optString("sender_role") == "ai" && x.optLong("id") == id) {
                val d = x.optJSONObject("order_draft")
                if (d != null && d.optLong("id") == id) return d
            }
        }
        return null
    }
    @JvmStatic @Throws(JSONException::class)
    fun form(payload: JSONObject): JSONObject {
        val result = JSONObject()
        for (k in formFields) if (payload.has(k)) result.put(k, payload.get(k))
        return result
    }
}
