package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.util.Locale
import kotlin.math.floor

/** Exact seller catalog, revision and stock guards; no direct database writes. */
object SellerCatalogPolicy {
    @JvmStatic fun row(p: JSONObject?): Boolean = p != null && EngagementPolicy.positive(p.opt("id")) > 0 &&
        EngagementPolicy.positive(p.opt("revision")) > 0 && p.opt("stock") is Number &&
        range(p.opt("stock"), 0, 100000) && !p.optBoolean("deleted") && p.isNull("deleted_at")
    @JvmStatic fun range(o: Any?, min: Long, max: Long): Boolean {
        val n = (o as? Number)?.toDouble() ?: return false
        return n.isFinite() && n == floor(n) && n >= min && n <= max
    }
    @JvmStatic fun find(a: JSONArray?, id: Long): JSONObject? = SellerPolicy.rows(a).firstOrNull { row(it) && it.optLong("id") == id }
    @JvmStatic fun same(old: JSONObject?, fresh: JSONObject?): Boolean = old != null && fresh != null && row(old) && row(fresh) &&
        old.optLong("id") == fresh.optLong("id") && old.optLong("revision") == fresh.optLong("revision") && old.optLong("stock") == fresh.optLong("stock")
    @JvmStatic fun valid(title: String, cat: String, desc: String, price: Long, stock: Long): Boolean =
        title.trim { it <= ' ' }.length in 1..120 && cat.trim { it <= ' ' }.length in 1..60 &&
            desc.length <= 500 && price in 1..100000000 && stock in 0..100000
    @JvmStatic fun variants(f: String, s: String, c: String): Boolean = f.length <= 80 && s.length <= 40 && c.length <= 40 &&
        !(f + s + c).matches(Regex("(?s).*\\p{Cntrl}.*")) && if (f.isEmpty()) s.isEmpty() && c.isEmpty() else s.isNotEmpty() || c.isNotEmpty()
    @JvmStatic fun duplicate(all: JSONArray?, id: Long, f: String, s: String, c: String): Boolean =
        f.isNotEmpty() && SellerPolicy.rows(all).any { p -> row(p) && id != p.optLong("id") &&
            f.equals(CatalogPolicy.value(p, "variant_family"), ignoreCase = true) &&
            s.equals(CatalogPolicy.value(p, "variant_size"), ignoreCase = true) &&
            c.equals(CatalogPolicy.value(p, "variant_color"), ignoreCase = true) }
    @JvmStatic fun photo(x: String?): Boolean = x != null && x.length <= 108000 && x.matches(Regex("data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}"))
    @JvmStatic fun photoCap(all: JSONArray?, id: Long): Boolean = SellerPolicy.rows(all).count { row(it) && it.optLong("id") != id && it.optString("image").startsWith("data:image/jpeg;base64,") } < 10
    @JvmStatic @Throws(JSONException::class) fun bulk(old: JSONObject?, fields: JSONObject): JSONObject {
        if (old == null || !row(old)) throw IllegalArgumentException()
        return JSONObject(fields.toString()).put("id", old.optLong("id")).put("revision", old.optLong("revision")).put("expected_stock", old.optInt("stock")).put("active", old.optBoolean("active"))
    }
    @JvmStatic fun ack(r: JSONObject?, id: Long, action: String?): Boolean {
        if (r == null) return false
        if (action == "bulk") return r.optInt("created", -1) == 0 && r.optInt("updated", -1) + r.optInt("skipped", -1) == 1 && r.optInt("updated", -1) >= 0 && r.optInt("skipped", -1) >= 0
        val got = EngagementPolicy.positive(r.opt("product_id"))
        return got > 0 && (id == 0L || id == got) && (action != "product_delete" || r.opt("deleted") == true)
    }
    @JvmStatic fun search(a: JSONArray?, q: String): List<JSONObject> {
        val needle = q.trim { it <= ' ' }.lowercase(Locale.ROOT)
        return ArrayList(SellerPolicy.rows(a).filter { p ->
            row(p) && (p.optString("title") + " " + p.optString("category") + " " + p.optLong("id") + " " +
                CatalogPolicy.value(p, "variant_family") + " " + CatalogPolicy.value(p, "variant_size") + " " + CatalogPolicy.value(p, "variant_color")).lowercase(Locale.ROOT).contains(needle)
        })
    }
}
