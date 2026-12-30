package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.util.Locale

/** Read watermark uses only displayed, valid inbound messages. */
object SellerInboxPolicy {
    @JvmStatic fun unread(t: JSONObject?): Long = maxOf(0L, t?.optLong("unread_count", 0) ?: 0L)
    @JvmStatic fun latest(t: JSONObject?): Long = maxOf(0L, t?.optLong("last_buyer_message_id", 0) ?: 0L)
    @JvmStatic fun read(t: JSONObject?): Long = maxOf(0L, t?.optLong("last_read_message_id", 0) ?: 0L)
    @JvmStatic fun row(t: JSONObject?): Boolean = t != null && InboxPolicy.uuid(t.optString("id")) && t.opt("unread_count") is Number &&
        t.optLong("unread_count", -1) >= 0 && t.opt("buyer_name") is String
    @JvmStatic fun find(a: JSONArray?, id: String?): JSONObject? = if (!InboxPolicy.uuid(id)) null
        else SellerPolicy.rows(a).firstOrNull { row(it) && id == it.optString("id") }
    @JvmStatic fun clean(a: JSONArray?): JSONArray {
        val out = JSONArray(); val seen = HashSet<String>()
        for (t in SellerPolicy.rows(a)) if (row(t) && seen.add(t.optString("id"))) out.put(t)
        return out
    }
    @JvmStatic fun matches(t: JSONObject?, filter: String?, query: String): Boolean {
        if (t == null || !row(t)) return false
        val last = t.optString("last_role")
        val ok = filter == "all" || (filter == "unread" && unread(t) > 0) || (filter == "waiting" && last == "buyer") ||
            (filter == "ai" && last == "ai") || (filter == "human" && last == "admin")
        val q = query.trim { it <= ' ' }.lowercase(Locale.ROOT)
        return ok && (t.optString("buyer_name") + " " + t.optString("preview") + " " + t.optString("id")).lowercase(Locale.ROOT).contains(q)
    }
    @JvmStatic fun conversations(a: JSONArray?): Int = SellerPolicy.rows(clean(a)).count { unread(it) > 0 }
    @JvmStatic fun newestDisplayedBuyer(messages: JSONArray?): Long {
        var n = 0L
        for (m in SellerPolicy.rows(messages)) if (InboxPolicy.message(m) && m.optString("sender_role") == "buyer") n = maxOf(n, m.optLong("id"))
        return n
    }
    @JvmStatic fun through(displayed: JSONArray?, summary: JSONObject?, localRead: Long): Long {
        val seen = newestDisplayedBuyer(displayed)
        return if (seen > maxOf(localRead, read(summary))) seen else 0L
    }
    @JvmStatic fun ack(r: JSONObject?, through: Long): Boolean = r != null && r.optLong("last_read_message_id", 0) >= through && r.optLong("unread_count", -1) >= 0
    @JvmStatic fun priority(t: JSONObject?, now: Instant): String {
        if (t == null) return "Updated · foreground refresh"
        try {
            val wait = OffsetDateTime.parse(t.optString("ai_wait_until")).toInstant()
            if (wait.isAfter(now)) return "Human priority · AI waits " + maxOf(1L, Duration.between(now, wait).seconds) + "s"
        } catch (_: Exception) {}
        try { if (OffsetDateTime.parse(t.optString("human_until")).toInstant().isAfter(now)) return "Human support active · AI waiting" } catch (_: Exception) {}
        return "Updated · foreground refresh"
    }
    @JvmStatic fun countNewUnread(old: JSONArray?, fresh: JSONArray?): Int =
        SellerPolicy.rows(clean(fresh)).count { t -> unread(t) > 0 && latest(t) > latest(find(old, t.optString("id"))) }
}
