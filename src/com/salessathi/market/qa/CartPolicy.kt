package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/** Constructs a sample quote from exact active SKUs; no mutation or ordering. */
object CartPolicy {
    private val variantFields = arrayOf("variant_family", "variant_size", "variant_color")
    private val lineFields = arrayOf("id", "quantity", "price") + variantFields

    @JvmStatic fun product(catalog: JSONArray?, id: Long): JSONObject? =
        CatalogPolicy.active(catalog).firstOrNull { it.optLong("id") == id }
    @JvmStatic fun sameOwner(role: String?, email: String?, nextRole: String?, nextEmail: String?): Boolean =
        role == "buyer" && nextRole == "buyer" && !email.isNullOrEmpty() && email.equals(nextEmail, ignoreCase = true)
    @JvmStatic fun units(cart: Map<Long, Int?>): Int = cart.values.filterNotNull().filter { it > 0 }.sum()
    @JvmStatic fun quick(id: Long, quantity: Int): MutableMap<Long, Int> = linkedMapOf(id to quantity)
    @JvmStatic fun valid(p: JSONObject?, quantity: Int): Boolean =
        p != null && ProductPolicy.active(p) && quantity in 1..ProductPolicy.maxQuantity(p) && p.optLong("price", -1) > 0
    @JvmStatic @Throws(JSONException::class)
    fun lines(catalog: JSONArray?, selection: Map<Long, Int?>): JSONArray {
        require(selection.isNotEmpty()) { "Empty cart" }
        val out = JSONArray()
        for ((id, q) in selection) {
            val p = product(catalog, id)
            if (q == null || p == null || !valid(p, q)) throw IllegalArgumentException("Product or stock changed")
            val line = JSONObject().put("id", id).put("quantity", q).put("price", p.optLong("price"))
            for (k in variantFields) line.put(k, if (p.isNull(k)) JSONObject.NULL else p.get(k))
            out.put(line)
        }
        return out
    }
    @JvmStatic fun sameLines(a: JSONArray?, b: JSONArray?): Boolean {
        if (a == null || b == null || a.length() != b.length()) return false
        for (i in 0 until a.length()) {
            val x = a.optJSONObject(i) ?: return false
            val y = b.optJSONObject(i) ?: return false
            if (lineFields.any { x.opt(it) != y.opt(it) }) return false
        }
        return true
    }
}
