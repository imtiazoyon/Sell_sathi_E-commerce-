package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.security.MessageDigest
import java.nio.charset.StandardCharsets
import java.util.Locale

/** Preview quote checks only; final order/coupon authority remains server-side. */
object CheckoutPolicy {
    const val COD = "cod_preview"
    const val ONLINE = "online_preview"
    @JvmStatic fun code(raw: String?): String = (raw?.trim { it <= ' ' } ?: "").uppercase(Locale.ROOT)
    @JvmStatic fun codeValid(raw: String?): Boolean = code(raw).matches(Regex("[A-Z0-9][A-Z0-9_-]{2,19}"))
    @JvmStatic fun whole(q: JSONObject, key: String): Boolean {
        val v = q.opt(key)
        return v is Number && v.toDouble().isFinite() && v.toDouble() == v.toLong().toDouble()
    }
    @JvmStatic fun quoteValid(q: JSONObject?, raw: String?, subtotal: Long): Boolean =
        q != null && whole(q, "subtotal") && whole(q, "coupon_revision") && whole(q, "discount_amount") && whole(q, "item_total") &&
            codeValid(raw) && code(raw) == q.optString("coupon_code") && q.optLong("subtotal", -1) == subtotal &&
            q.optLong("coupon_revision", 0) in 1L..Int.MAX_VALUE.toLong() && q.optLong("discount_amount", 0) > 0 &&
            q.optLong("discount_amount") <= subtotal && q.optLong("item_total", -1) == subtotal - q.optLong("discount_amount")
    @JvmStatic fun sameQuote(q: JSONObject?, other: JSONObject?, raw: String?, subtotal: Long): Boolean =
        q != null && other != null && quoteValid(q, raw, subtotal) && quoteValid(other, raw, subtotal) &&
            q.optInt("coupon_revision") == other.optInt("coupon_revision") && q.optLong("discount_amount") == other.optLong("discount_amount")
    @JvmStatic fun approved(method: String?, result: String?): Boolean =
        method == COD || (method == ONLINE && result == "approved")
    @JvmStatic fun fee(method: String?, district: String?): Long = if (method == ONLINE) 0L else AddressPolicy.fee(district)
    @JvmStatic fun discount(method: String?, quote: JSONObject?): Long =
        if (method == COD && quote != null) quote.optLong("discount_amount", 0) else 0L
    @JvmStatic fun total(method: String?, district: String?, subtotal: Long, quote: JSONObject?): Long {
        val fee = fee(method, district)
        return if (fee < 0) -1L else Math.addExact(subtotal - discount(method, quote), fee)
    }
    @JvmStatic @Throws(JSONException::class)
    fun payload(lines: JSONArray?, address: JSONObject?, method: String?, result: String?, quote: JSONObject?, ack: Boolean): JSONObject {
        if (!ack || !AddressPolicy.valid(address) || !approved(method, result) || lines == null || lines.length() == 0)
            throw IllegalArgumentException("Invalid preview")
        val p = JSONObject().put("items", lines).put("delivery_address", address).put("payment_method", method)
            .put("simulation_result", if (method == ONLINE) "approved" else JSONObject.NULL).put("preview_ack", true)
        if (method == COD) {
            p.put("fulfillment_version", 1).put("delivery_fee_quote", AddressPolicy.fee(AddressPolicy.str(address, "district")))
            if (quote != null) {
                var subtotal = 0L
                for (i in 0 until lines.length()) {
                    val x = lines.getJSONObject(i)
                    subtotal += x.getLong("price") * x.getInt("quantity")
                }
                val c = quote.optString("coupon_code")
                if (!quoteValid(quote, c, subtotal)) throw IllegalArgumentException("Invalid coupon")
                p.put("coupon_code", c).put("coupon_revision", quote.getInt("coupon_revision")).put("discount_quote", quote.getLong("discount_amount"))
            }
        } else if (quote != null) throw IllegalArgumentException("Coupons COD only")
        return p
    }
    @JvmStatic fun hash(s: String): String = try {
        MessageDigest.getInstance("SHA-256").digest(s.toByteArray(StandardCharsets.UTF_8))
            .joinToString("") { String.format(Locale.ROOT, "%02x", it.toInt() and 255) }
    } catch (e: Exception) { throw IllegalStateException(e) }
    @JvmStatic fun matchingPending(pending: JSONObject?, fingerprint: String): Boolean =
        pending != null && fingerprint == pending.optString("fingerprint") && pending.optString("key").matches(Regex("[0-9a-fA-F-]{36}"))
    @JvmStatic fun deterministicRejection(status: Int): Boolean = status in setOf(400, 401, 403, 409, 422, 429)
}
