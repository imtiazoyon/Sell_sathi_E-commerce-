package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONObject

/** Read-only wishlist/rating validation; the server still owns buyer permissions. */
object EngagementPolicy {
    @JvmField val CODES = arrayOf("overall", "as_expected", "quality", "value", "packaging", "needs_improvement")
    @JvmField val LABELS = arrayOf("Overall experience", "As expected", "Product quality", "Value for money", "Packaging", "Needs improvement")
    @JvmStatic fun positive(o: Any?): Long = try {
        val s = o.toString()
        if (s.matches(Regex("[1-9][0-9]*"))) java.lang.Long.parseLong(s) else 0L
    } catch (_: Exception) { 0L }
    @JvmStatic fun count(o: Any?): Int = positive(o).let { if (it <= Int.MAX_VALUE) it.toInt() else 0 }
    @JvmStatic fun validRating(r: JSONObject?): Boolean =
        r != null && count(r.opt("count")) > 0 && r.optDouble("average").isFinite() && r.optDouble("average") in 1.0..5.0
    @JvmStatic fun eligible(state: JSONObject?): List<Long> {
        val ids = linkedSetOf<Long>()
        val a = state?.optJSONArray("eligible_orders")
        if (a != null) for (i in 0 until a.length()) positive(a.opt(i)).let { if (it > 0) ids.add(it) }
        return ArrayList(ids)
    }
    @JvmStatic fun reviewValid(sku: Long, order: Long, rating: Int, feedback: String?, state: JSONObject?): Boolean =
        sku in 1L..Int.MAX_VALUE.toLong() && order > 0 && rating in 1..5 && feedback != null && feedback in CODES && order in eligible(state)
    @JvmStatic fun acknowledged(result: JSONObject?, sku: Long, saved: Boolean): Boolean =
        result != null && positive(result.opt("product_id")) == sku && result.opt("saved") is Boolean && result.optBoolean("saved") == saved
    @JvmStatic fun sameBuyer(owner: String?, snapshot: JSONObject?): Boolean =
        snapshot != null && !owner.isNullOrEmpty() && snapshot.optString("role") == "buyer" &&
            owner.equals(snapshot.optString("email"), ignoreCase = true)
    @JvmStatic fun findActive(products: JSONArray?, sku: Long): JSONObject? =
        CatalogPolicy.active(products).firstOrNull { it.optLong("id") == sku }
    @JvmStatic fun shownWishlist(saved: JSONArray?, catalog: JSONArray?): List<JSONObject> {
        val result = mutableListOf<JSONObject>()
        val seen = hashSetOf<Long>()
        if (saved != null) for (i in 0 until saved.length()) {
            val id = positive(saved.optJSONObject(i)?.opt("id"))
            val current = findActive(catalog, id)
            if (current != null && seen.add(id)) result.add(current)
        }
        return result
    }
}
