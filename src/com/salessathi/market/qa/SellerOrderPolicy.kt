package com.salessathi.market.qa

import org.json.JSONException
import org.json.JSONObject

/** Server-checked sample fulfillment actions and stale order guard. */
object SellerOrderPolicy {
    @JvmStatic fun eligible(o: JSONObject?, action: String?, restock: Boolean?): Boolean {
        if (o == null || EngagementPolicy.positive(o.opt("id")) < 1) return false
        val v = o.optInt("fulfillment_version", -1); val s = OrderPolicy.status(o); val paid = o.opt("paid") == true
        if (v == 0) {
            if (restock != null) return false
            return (action == "confirm" && s == "pending") || (action == "pay" && s == "confirmed" && !paid) ||
                (action == "cancel" && s in listOf("pending", "confirmed"))
        }
        if (v != 1) return false
        if (action == "receive_return") return restock != null && s in listOf("return_requested", "shipped")
        if (restock != null) return false
        return when (action) {
            "confirm" -> s == "pending"
            "pack" -> s == "confirmed"
            "ship" -> s == "packed"
            "deliver" -> s == "shipped"
            "pay" -> s == "delivered" && !paid
            "cancel" -> s in listOf("pending", "confirmed", "packed")
            "refund_preview" -> s == "returned" && o.optString("refund_status") == "pending_preview"
            else -> false
        }
    }
    @JvmStatic fun target(o: JSONObject?, action: String): String = when (action) {
        "confirm" -> "confirmed"
        "pack" -> "packed"
        "ship" -> "shipped"
        "deliver" -> "delivered"
        "cancel" -> "cancelled"
        "receive_return" -> "returned"
        else -> OrderPolicy.status(o)
    }
    @JvmStatic fun same(old: JSONObject?, fresh: JSONObject?): Boolean = old != null && fresh != null && old.optLong("id") > 0 &&
        old.optLong("id") == fresh.optLong("id") && old.optInt("fulfillment_version", -1) == fresh.optInt("fulfillment_version", -2) &&
        OrderPolicy.status(old) == OrderPolicy.status(fresh) && old.optBoolean("paid") == fresh.optBoolean("paid") &&
        OrderPolicy.str(old, "refund_status") == OrderPolicy.str(fresh, "refund_status")
    @JvmStatic @Throws(JSONException::class) fun params(id: Long, action: String?, restock: Boolean?): JSONObject {
        if (id < 1 || (action == "receive_return") != (restock != null)) throw IllegalArgumentException("Invalid action")
        val p = JSONObject().put("order_id", id)
        if (restock != null) p.put("restock", restock)
        return p
    }
    @JvmStatic fun ack(old: JSONObject?, action: String, response: JSONObject?): Boolean =
        old != null && response != null && response.optLong("order_id") == old.optLong("id") && action == response.optString("action") &&
            (old.optInt("fulfillment_version") == 0 || target(old, action) == response.optString("fulfillment_status"))
    @JvmStatic fun attention(o: JSONObject): Boolean = o.optInt("fulfillment_version") == 1 && OrderPolicy.status(o) in listOf("pending", "return_requested")
    @JvmStatic fun filter(o: JSONObject?, mode: String): Boolean {
        val s = OrderPolicy.status(o)
        return when (mode) {
            "pending" -> s == "pending"
            "progress" -> s in listOf("confirmed", "packed", "shipped", "delivered")
            "closed" -> s in listOf("cancelled", "returned", "return_requested")
            else -> true
        }
    }
}
