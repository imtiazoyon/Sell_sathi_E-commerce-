package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONObject

/** Exact SKU selection remains purely local; server checks all actions again. */
object ProductPolicy {
    @JvmStatic fun active(p: JSONObject?): Boolean =
        p != null && p.opt("active") == true && EngagementPolicy.positive(p.opt("id")) > 0 && p.isNull("deleted_at")
    @JvmStatic fun maxQuantity(p: JSONObject?): Int =
        if (p != null && active(p)) p.optInt("stock").coerceIn(0, 99) else 0
    @JvmStatic fun canBuy(p: JSONObject?, count: Int, buyer: Boolean, maintenance: Boolean): Boolean =
        buyer && !maintenance && count in 1..maxQuantity(p)
    @JvmStatic fun canAdd(p: JSONObject?, already: Int, count: Int, buyer: Boolean): Boolean =
        buyer && already >= 0 && count >= 1 && count <= maxQuantity(p) - already
    @JvmStatic fun variants(products: JSONArray?, selected: JSONObject?): List<JSONObject> {
        if (selected == null || !active(selected)) return ArrayList()
        val family = CatalogPolicy.value(selected, "variant_family")
        if (family.isEmpty()) return ArrayList()
        return ArrayList(CatalogPolicy.active(products)
            .filter { family.equals(CatalogPolicy.value(it, "variant_family"), ignoreCase = true) }
            .sortedBy { it.optLong("id") })
    }
    @JvmStatic fun related(products: JSONArray?, selected: JSONObject?, limit: Int): List<JSONObject> {
        if (selected == null || !active(selected)) return ArrayList()
        return ArrayList(CatalogPolicy.active(products)
            .filter { it.optLong("id") != selected.optLong("id") && CatalogPolicy.value(it, "category") == CatalogPolicy.value(selected, "category") }
            .sortedWith(compareByDescending { it.optDouble("rating", 0.0) }).take(limit.coerceAtLeast(0)))
    }
    @JvmStatic fun origin(screen: String?, previous: String?): String? = when (screen) {
        "store", "wishlist", "chat" -> screen
        "product", "checkout" -> previous
        else -> "store"
    }
}
