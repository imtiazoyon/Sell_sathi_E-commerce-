package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.TreeMap

/** Private thread and message presentation; the server remains authoritative. */
object InboxPolicy {
    @JvmField val ROLES: MutableSet<String> = hashSetOf("buyer", "admin", "ai")
    @JvmField val OUTCOMES: MutableSet<String> = hashSetOf("declined", "missed", "cancelled", "ended", "ai_unavailable", "ai_ended", "user_ended", "timeout", "disconnected", "connection_lost")
    private val idPattern = Regex("(?i)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
    private val linkPattern = Regex("""(?<![\w/.:@-])https://salessathi-commerce-lab\.imtiazahmedoyon\.workers\.dev/\?product=([1-9]\d{0,9})(?![\w&=/?#%.:-])""")
    @JvmStatic fun uuid(s: String?): Boolean = s != null && s.matches(idPattern)
    @JvmStatic fun thread(r: JSONObject?): String? = if (r == null || r.isNull("thread_id")) null else r.optString("thread_id")
    @JvmStatic fun threadMatches(request: String?, r: JSONObject?, buyer: Boolean): Boolean {
        val actual = thread(r)
        return (actual == null || uuid(actual)) && if (request == null) buyer else request == actual
    }
    @JvmStatic fun instant(o: JSONObject?): Instant? = try {
        OffsetDateTime.parse(o!!.optString("sent_at")).toInstant()
    } catch (_: Exception) { null }
    @JvmStatic fun `when`(o: JSONObject?, format: String): String =
        instant(o)?.let { DateTimeFormatter.ofPattern(format, Locale.US).withZone(ZoneId.of("Asia/Dhaka")).format(it) } ?: ""
    @JvmStatic fun message(x: JSONObject?): Boolean = x != null && EngagementPolicy.positive(x.opt("id")) > 0 &&
        x.optString("sender_role") in ROLES && x.opt("body") is String && instant(x) != null
    @JvmStatic fun call(x: JSONObject?): Boolean = x != null && uuid(x.optString("id")) && instant(x) != null && x.optString("outcome") in OUTCOMES
    @JvmStatic fun outgoing(x: JSONObject, role: String, call: Boolean): Boolean =
        if (call) role == if (x.optString("direction") == "admin") "admin" else "buyer"
        else role == x.optString("sender_role") || (role == "admin" && x.optString("sender_role") == "ai")
    @JvmStatic fun merge(old: JSONArray?, next: JSONArray?): JSONArray {
        val rows = TreeMap<Long, JSONObject>()
        for (a in arrayOf(old, next)) if (a != null) for (i in 0 until a.length()) {
            val x = a.optJSONObject(i)
            if (x != null && message(x)) rows[x.optLong("id")] = x
        }
        return JSONArray().also { out -> rows.values.forEach { out.put(it) } }
    }
    @JvmStatic fun first(a: JSONArray?): Long = if (a != null && a.length() > 0) a.optJSONObject(0)!!.optLong("id") else 0L
    @JvmStatic fun calls(ai: JSONArray?, human: JSONArray?): JSONArray {
        val unique = LinkedHashMap<String, JSONObject>()
        for (a in arrayOf(human, ai)) if (a != null) for (i in 0 until a.length()) {
            val x = a.optJSONObject(i)
            if (x == null || !call(x)) continue
            val safe = JSONObject()
            try {
                safe.put("id", x.optString("id"))
                safe.put("sent_at", x.optString("sent_at"))
                safe.put("outcome", x.optString("outcome"))
                safe.put("duration_seconds", if (x.isNull("duration_seconds")) JSONObject.NULL else x.opt("duration_seconds"))
                safe.put("direction", if (x.optString("direction") == "admin") "admin" else "buyer")
                safe.put("kind", if (a === ai || x.optString("kind") != "human") "ai" else "human")
            } catch (_: JSONException) { continue }
            unique[safe.optString("id")] = safe
        }
        return JSONArray().also { out -> unique.values.forEach { out.put(it) } }
    }
    @JvmStatic fun timeline(messages: JSONArray?, calls: JSONArray?): List<JSONObject> {
        val out = ArrayList<JSONObject>()
        for (a in arrayOf(messages, calls)) if (a != null) for (i in 0 until a.length()) {
            val x = a.optJSONObject(i)
            if (x != null && (if (a === messages) message(x) else call(x))) out.add(x)
        }
        out.sortWith(Comparator { a, b ->
            val time = instant(a)!!.compareTo(instant(b)!!)
            if (time != 0) time else {
                val ac = call(a); val bc = call(b)
                if (ac != bc) if (ac) 1 else -1
                else if (ac) a.optString("id").compareTo(b.optString("id")) else a.optLong("id").compareTo(b.optLong("id"))
            }
        })
        return out
    }
    @JvmStatic fun duration(x: JSONObject): String {
        val raw = x.opt("duration_seconds")
        if (raw == null || raw === JSONObject.NULL || !raw.toString().matches(Regex("0|[1-9][0-9]{0,2}"))) return "সময় অজানা"
        val sec = x.optInt("duration_seconds", -1)
        return if (sec !in 0..300) "সময় অজানা" else String.format(Locale.US, "%d:%02d", sec / 60, sec % 60)
    }
    @JvmStatic fun links(x: JSONObject, catalog: JSONArray?): List<Long> {
        val out = ArrayList<Long>()
        if (x.optString("sender_role") != "ai") return out
        for (m in linkPattern.findAll(x.optString("body"))) {
            val id = m.groupValues[1].toLong()
            if (id <= Int.MAX_VALUE && EngagementPolicy.findActive(catalog, id) != null && id !in out) out.add(id)
        }
        return out
    }
    @JvmStatic fun confirmed(result: JSONObject?, thread: String?, role: String, body: String): Boolean =
        result != null && message(result) && role == result.optString("sender_role") && body == result.optString("body") &&
            uuid(thread(result)) && (thread == null || thread == thread(result))
}
