package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer
import java.util.Locale

/** Display-side catalog policy, excluding inactive/deleted SKUs. */
object CatalogPolicy {
    private val searchFields = arrayOf("title", "category", "description", "variant_family", "variant_size", "variant_color", "id")
    @JvmStatic fun norm(s: String?): String =
        Normalizer.normalize(s?.trim { it <= ' ' } ?: "", Normalizer.Form.NFC).lowercase(Locale.ROOT)
    @JvmStatic fun value(p: JSONObject, k: String): String = if (p.isNull(k)) "" else p.optString(k, "")
    @JvmStatic fun active(data: JSONArray?): List<JSONObject> {
        val out = mutableListOf<JSONObject>()
        if (data != null) for (i in 0 until data.length()) {
            val p = data.optJSONObject(i)
            if (p != null && ProductPolicy.active(p)) out.add(p)
        }
        return out
    }
    @JvmStatic fun categories(data: JSONArray?): List<String> =
        ArrayList(active(data).map { value(it, "category") }.filter { it.isNotEmpty() }.toSortedSet())
    @JvmStatic fun search(data: JSONArray?, query: String?, category: String?, sort: String?): List<JSONObject> {
        val q = norm(query)
        val out = active(data).filter { p ->
            (category.isNullOrEmpty() || category == value(p, "category")) &&
                (q.isEmpty() || searchFields.any { norm(value(p, it)).contains(q) })
        }
        return ArrayList(when (sort) {
            "1" -> out.sortedBy { it.optLong("price") }
            "2" -> out.sortedByDescending { it.optLong("price") }
            "3" -> out.sortedWith(compareByDescending { it.optDouble("rating", 0.0) })
            else -> out
        })
    }
    @JvmStatic fun deals(data: JSONArray?, max: Int): List<JSONObject> =
        ArrayList(active(data).filter { it.optDouble("discount", 0.0) > 0.0 }
            .sortedWith(compareByDescending { it.optDouble("discount") }).take(max.coerceAtLeast(0)))
    @JvmStatic fun nextLimit(current: Int, total: Int): Int =
        minOf(maxOf(0, total), maxOf(0, current) + 24)
}
