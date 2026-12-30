package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import kotlin.math.floor

/** Seller-only snapshot and dated sample accounting; no new writes. */
object SellerPolicy {
    @JvmStatic fun admin(snapshot: JSONObject?, owner: String?): Boolean =
        snapshot != null && snapshot.optString("role") == "admin" && !owner.isNullOrEmpty() &&
            owner.equals(snapshot.optString("email"), ignoreCase = true)
    @JvmStatic fun amount(o: JSONObject?, k: String): Long {
        val raw = o?.opt(k) as? Number ?: return 0L
        val n = raw.toDouble()
        return if (n.isFinite() && n >= 0 && n == floor(n) && n <= 9007199254740991.0) n.toLong() else 0L
    }
    @JvmStatic fun status(o: JSONObject): String = if (o.optInt("fulfillment_version") == 1) o.optString("fulfillment_status") else o.optString("status")
    @JvmStatic fun itemNet(o: JSONObject?): Long = maxOf(0L, amount(o, "total") - minOf(amount(o, "total"), amount(o, "discount_amount")))
    @JvmStatic fun due(o: JSONObject?): Long = itemNet(o) + amount(o, "delivery_fee")
    @JvmStatic fun paid(o: JSONObject): Boolean = o.opt("paid") == true && o.optString("status") == "confirmed" && status(o) !in listOf("cancelled", "returned")
    @JvmStatic fun date(input: String?): LocalDate? = try { OffsetDateTime.parse(input).atZoneSameInstant(ZoneId.of("Asia/Dhaka")).toLocalDate() } catch (_: Exception) { null }
    @JvmStatic fun event(o: JSONObject, name: String): String = rows(o.optJSONArray("fulfillment_events")).firstOrNull { name == it.optString("event") }?.optString("at") ?: ""
    @JvmStatic fun rows(a: JSONArray?): List<JSONObject> {
        val out = ArrayList<JSONObject>()
        if (a != null) for (i in 0 until a.length()) a.optJSONObject(i)?.let { out.add(it) }
        return out
    }
    @JvmStatic fun payment(o: JSONObject, audit: JSONArray?): String {
        val time = event(o, "cod_recorded_preview")
        if (date(time) != null) return time
        for (a in rows(audit)) {
            val r = a.optJSONObject("result")
            if (a.optString("kind") == "pay" && r != null && r.optLong("order_id") == o.optLong("id") && date(a.optString("created_at")) != null) return a.optString("created_at")
        }
        return ""
    }
    class Day(@JvmField val date: LocalDate) {
        @JvmField var orders=0L; @JvmField var net=0L; @JvmField var collected=0L; @JvmField var refunds=0L
    }
    class Sku(@JvmField val id: Long, @JvmField val title: String) {
        @JvmField var units=0L; @JvmField var gross=0L; @JvmField var stock=0L
    }
    class Analytics {
        @JvmField val days: MutableList<Day> = ArrayList()
        @JvmField val top: MutableList<Sku> = ArrayList()
        @JvmField val low: MutableList<Sku> = ArrayList()
        @JvmField var orders=0L; @JvmField var delivered=0L; @JvmField var cancelled=0L; @JvmField var returned=0L; @JvmField var pending=0L
        @JvmField var datedPaid=0L; @JvmField var undatedPaid=0L; @JvmField var undatedNet=0L
        @JvmField var gross=0L; @JvmField var discount=0L; @JvmField var net=0L; @JvmField var delivery=0L; @JvmField var collected=0L
        @JvmField var refunds=0L; @JvmField var refundPending=0L
        fun avg(): Long = if (datedPaid == 0L) 0L else Math.round(net.toDouble() / datedPaid)
    }
    @JvmStatic fun metrics(snapshot: JSONObject): LongArray {
        val n = LongArray(4)
        for (p in rows(snapshot.optJSONArray("products"))) if (p.opt("active") == true) { n[0]++; n[1] += amount(p, "stock") }
        for (o in rows(snapshot.optJSONArray("orders"))) { if (o.optString("status") == "pending") n[2]++; if (paid(o)) n[3] += itemNet(o) }
        return n
    }
    @JvmStatic fun analytics(snapshot: JSONObject, period: Int, now: Instant): Analytics {
        val span = if (period in listOf(7, 30, 90)) period else 30
        val a = Analytics()
        val last = now.atZone(ZoneId.of("Asia/Dhaka")).toLocalDate()
        val lookup = LinkedHashMap<LocalDate, Day>()
        for (i in span - 1 downTo 0) {
            val d = Day(last.minusDays(i.toLong()))
            a.days.add(d); lookup[d.date] = d
        }
        val audit = snapshot.optJSONArray("audit")
        val sku = HashMap<Long, Sku>()
        for (o in rows(snapshot.optJSONArray("orders"))) {
            val state = status(o)
            val created = date(o.optString("created_at"))?.let { lookup[it] }
            if (created != null) {
                created.orders++; a.orders++
                when (state) { "delivered" -> a.delivered++; "cancelled" -> a.cancelled++; "returned" -> a.returned++; "pending" -> a.pending++ }
            }
            if (o.optString("refund_status") == "pending_preview") a.refundPending += due(o)
            val refund = date(event(o, "refund_recorded_preview"))?.let { lookup[it] }
            if (refund != null && o.optString("refund_status") == "refunded_preview") { refund.refunds += due(o); a.refunds += due(o) }
            if (!paid(o)) continue
            val pd = date(payment(o, audit))
            if (pd == null) { a.undatedPaid++; a.undatedNet += itemNet(o); continue }
            val day = lookup[pd] ?: continue
            val merch = itemNet(o); val fee = amount(o, "delivery_fee"); val subtotal = amount(o, "total")
            a.datedPaid++; a.gross += subtotal; a.discount += subtotal - merch; a.net += merch; a.delivery += fee; a.collected += merch + fee
            day.net += merch; day.collected += merch + fee
            for (i in rows(o.optJSONArray("items"))) {
                val id = EngagementPolicy.positive(i.opt("product_id"))
                if (id <= 0) continue
                val p = sku.getOrPut(id) { Sku(id, i.optString("title", "Product")) }
                p.units += amount(i, "quantity"); p.gross += amount(i, "price") * amount(i, "quantity")
            }
        }
        a.top.addAll(sku.values.sortedWith(compareByDescending<Sku> { it.units }.thenByDescending { it.gross }.thenBy { it.id }).take(8))
        for (p in rows(snapshot.optJSONArray("products"))) if (p.opt("active") == true && p.opt("stock") is Number && amount(p, "stock") <= 5) {
            val id = EngagementPolicy.positive(p.opt("id"))
            if (id <= 0) continue
            val r = Sku(id, p.optString("title", "Product")); r.stock = amount(p, "stock"); r.units = sku[id]?.units ?: 0L
            a.low.add(r)
        }
        a.low.sortWith(compareBy<Sku> { it.stock }.thenByDescending { it.units }.thenBy { it.id })
        if (a.low.size > 12) a.low.subList(12, a.low.size).clear()
        return a
    }
}
