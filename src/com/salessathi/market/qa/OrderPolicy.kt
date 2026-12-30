package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Display-only historic order and sample invoice policy. */
object OrderPolicy {
    @JvmField val STEPS = arrayOf("pending", "confirmed", "packed", "shipped", "delivered")
    @JvmStatic fun str(j: JSONObject?, k: String): String = if (j == null || j.isNull(k)) "" else j.optString(k, "")
    @JvmStatic fun status(o: JSONObject?): String = if (o == null) "" else if (o.optInt("fulfillment_version") == 1) str(o, "fulfillment_status") else str(o, "status")
    @JvmStatic fun label(status: String): String = when (status) {
        "pending" -> "Pending"
        "confirmed" -> "Confirmed"
        "packed" -> "Packed"
        "shipped" -> "Shipped"
        "delivered" -> "Delivered"
        "cancelled" -> "Cancelled"
        "return_requested" -> "Return requested"
        "returned" -> "Returned"
        "cod_recorded_preview" -> "COD collection recorded (demo)"
        "refund_recorded_preview" -> "Refund recorded (demo)"
        else -> if (status.isEmpty()) "Unknown" else status
    }
    @JvmStatic fun buyerAction(o: JSONObject?, action: String?): Boolean {
        if (o == null || o.optInt("fulfillment_version") != 1 || o.optLong("id") < 1) return false
        val s = status(o)
        return (action == "buyer_cancel" && s in listOf("pending", "confirmed")) || (action == "request_return" && s == "delivered")
    }
    @JvmStatic fun step(o: JSONObject?): Int = STEPS.indexOf(status(o))
    @JvmStatic fun total(o: JSONObject): Long = Math.subtractExact(Math.addExact(o.optLong("total"), o.optLong("delivery_fee")), o.optLong("discount_amount"))
    @JvmStatic fun find(orders: JSONArray?, id: Long): JSONObject? {
        if (orders != null) for (i in 0 until orders.length()) {
            val o = orders.optJSONObject(i)
            if (o != null && o.optLong("id") == id) return o
        }
        return null
    }
    @JvmStatic fun `when`(s: String?): String {
        val zone = ZoneId.of("Asia/Dhaka")
        val format = DateTimeFormatter.ofPattern("dd MMM yyyy · h:mm a", Locale.ENGLISH)
        return try { Instant.parse(s).atZone(zone).format(format) } catch (_: Exception) {
            try { OffsetDateTime.parse(s).atZoneSameInstant(zone).format(format) } catch (_: Exception) { "" }
        }
    }
    @JvmStatic fun itemTitle(i: JSONObject): String {
        val family = str(i, "variant_family")
        val variant = if (family.isEmpty()) "" else " · " + family +
            (if (str(i, "variant_size").isEmpty()) "" else " · Size: " + str(i, "variant_size")) +
            (if (str(i, "variant_color").isEmpty()) "" else " · Color: " + str(i, "variant_color"))
        return str(i, "title") + variant + " · SKU #" + i.optLong("product_id")
    }
    @JvmStatic fun updates(orders: JSONArray?): List<JSONObject> {
        val entries = ArrayList<JSONObject>()
        if (orders == null) return entries
        for (i in 0 until orders.length()) {
            val o = orders.optJSONObject(i) ?: continue
            val ev = o.optJSONArray("fulfillment_events") ?: continue
            for (j in 0 until ev.length()) {
                val e = ev.optJSONObject(j) ?: continue
                if (str(e, "at").isEmpty()) continue
                try { entries.add(JSONObject().put("order_id", o.optLong("id")).put("event", str(e, "event")).put("at", str(e, "at"))) }
                catch (_: JSONException) {}
            }
        }
        entries.sortWith(Comparator { a, b ->
            val c = try { OffsetDateTime.parse(str(b, "at")).toInstant().compareTo(OffsetDateTime.parse(str(a, "at")).toInstant()) }
            catch (_: Exception) { str(b, "at").compareTo(str(a, "at")) }
            if (c != 0) c else b.optLong("order_id").compareTo(a.optLong("order_id"))
        })
        return ArrayList(entries.subList(0, minOf(8, entries.size)))
    }
    @JvmStatic fun money(n: Long): String = "BDT " + String.format(Locale.US, "%,d", n)
    @JvmStatic fun invoice(o: JSONObject?): List<String> {
        if (o == null || o.optLong("id") < 1) throw IllegalArgumentException("Invalid historical order")
        val lines = ArrayList<String>()
        lines.add("SalesSathi Market · Demo invoice" + if (o.optBoolean("paid")) " / receipt" else "")
        lines.add("SS-DEMO-" + o.optLong("id") + " · Order #" + o.optLong("id") + " · " + `when`(str(o, "created_at")))
        lines.add("PREVIEW DOCUMENT ONLY. Not a tax invoice. No real payment or shipment.")
        lines.add("Order: " + label(status(o)))
        lines.add("Payment: " + if (o.optBoolean("paid")) "Recorded (demo)" else "Not paid")
        lines.add("Refund: " + if (str(o, "refund_status").isEmpty()) "none" else str(o, "refund_status"))
        val items = o.optJSONArray("items")
        if (items != null) for (i in 0 until items.length()) {
            val x = items.optJSONObject(i) ?: continue
            lines.add(itemTitle(x))
            lines.add("Qty " + x.optInt("quantity") + " × " + money(x.optLong("price")) + " = " + money(x.optLong("price") * x.optInt("quantity")))
        }
        lines.add("Item subtotal: " + money(o.optLong("total")))
        if (o.optLong("discount_amount") > 0) lines.add("Demo coupon " + str(o, "coupon_code") + " : -" + money(o.optLong("discount_amount")))
        lines.add("Demo delivery fee: " + money(o.optLong("delivery_fee")))
        lines.add("Demo total: " + money(total(o)))
        if (o.optBoolean("paid")) lines.add("Demo collection recorded: " + money(total(o)))
        if (str(o, "refund_status") == "refunded_preview") lines.add("Demo refund recorded: " + money(total(o)))
        if (str(o, "tracking_number").isNotEmpty()) lines.add("Demo tracking: " + str(o, "tracking_number"))
        return lines
    }
}
