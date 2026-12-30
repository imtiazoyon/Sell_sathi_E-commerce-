package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/** Seller sample coupon and site field limits. */
object SellerSettingsPolicy {
    @JvmField val COUPON = arrayOf("code", "kind", "value", "min_subtotal", "max_discount", "starts_on", "ends_on", "max_uses", "per_buyer_limit", "active", "revision")
    @JvmField val AUDIT: MutableSet<String> = hashSetOf("product_add", "product_edit", "product_hide", "product_delete", "product_variant", "bulk_catalog", "checkout", "confirm", "cancel", "pay", "pack", "ship", "deliver", "buyer_cancel", "request_return", "receive_return", "refund_preview", "coupon_save", "site_update")
    @JvmStatic fun integer(s: String?, min: Long, max: Long): Long {
        if (s == null || !s.matches(Regex("[0-9]{1,15}"))) return -1L
        return try { s.toLong().let { if (it in min..max) it else -1L } } catch (_: Exception) { -1L }
    }
    @JvmStatic fun num(p: JSONObject, k: String, min: Long, max: Long): Boolean =
        p.opt(k) is Number && integer(p.opt(k).toString(), min, max) >= 0
    @JvmStatic fun coupon(p: JSONObject?): Boolean {
        if (p == null || p.length() != COUPON.size || !p.optString("code").matches(Regex("[A-Z0-9][A-Z0-9_-]{2,19}")) ||
            p.optString("kind") !in listOf("fixed", "percent") || p.opt("active") !is Boolean) return false
        if (!num(p, "value", 1, if (p.optString("kind") == "percent") 100 else 100000000) ||
            !num(p, "min_subtotal", 0, 100000000000L) ||
            !(p.has("max_discount") && (p.isNull("max_discount") || num(p, "max_discount", 1, 100000000000L))) ||
            !num(p, "max_uses", 1, 100) || !num(p, "per_buyer_limit", 1, p.optLong("max_uses")) ||
            !num(p, "revision", 0, 999999999999999L)) return false
        return try {
            val s = p.optString("starts_on"); val e = p.optString("ends_on")
            val pattern = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")
            if (!s.matches(pattern) || !e.matches(pattern)) return false
            val start = LocalDate.parse(s); val finish = LocalDate.parse(e)
            if (start.year < 1 || finish.year < 1) return false
            ChronoUnit.DAYS.between(start, finish) in 0L..366L
        } catch (_: Exception) { false }
    }
    @JvmStatic fun find(a: JSONArray?, code: String): JSONObject? = SellerPolicy.rows(a).firstOrNull { code == it.optString("code") }
    @JvmStatic @Throws(JSONException::class) fun fields(old: JSONObject): JSONObject {
        val p = JSONObject()
        for (k in COUPON) p.put(k, if (old.isNull(k)) JSONObject.NULL else old.get(k))
        return p
    }
    @JvmStatic fun fresh(form: JSONObject, all: JSONArray?): Boolean {
        val current = find(all, form.optString("code")); val revision = form.optLong("revision")
        return if (revision == 0L) current == null && all != null && all.length() < 50 else current != null && current.optLong("revision") == revision
    }
    @JvmStatic fun ack(p: JSONObject, result: JSONObject?): Boolean = result != null && p.optString("code") == result.optString("code") &&
        result.optLong("revision") == p.optLong("revision") + 1
    @JvmStatic fun site(t: String, s: String, a: String): Boolean =
        t.trim { it <= ' ' }.length in 1..80 && s.trim { it <= ' ' }.length in 1..160 && a.trim { it <= ' ' }.length in 1..100
    @JvmStatic fun auditLabel(row: JSONObject): String = row.optString("kind").let { if (it in AUDIT) it.replace('_', ' ') else "Other seller action" }
    @JvmStatic fun digits(x: String): String = buildString { for (c in x) append(if (c in '০'..'৯') '0' + (c - '০') else c) }
}
