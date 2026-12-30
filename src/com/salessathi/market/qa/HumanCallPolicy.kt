package com.salessathi.market.qa

import org.json.JSONObject
import java.time.Duration
import java.time.OffsetDateTime

/** Pure server-authoritative call routing, shared with the legacy Java screens. */
object HumanCallPolicy {
    private val directions = setOf("buyer", "admin")
    private val phases = setOf("ringing", "human", "ai", "ended")

    @JvmStatic fun row(r: JSONObject?): Boolean =
        r != null && InboxPolicy.uuid(r.optString("id")) &&
            InboxPolicy.uuid(r.optString("thread_id")) &&
            r.optString("direction") in directions && r.optString("phase") in phases &&
            (r.opt("mine") is Boolean || (r.optString("phase") == "ringing" && r.isNull("mine")))

    @JvmStatic fun duration(r: JSONObject?, key: String): Long = try {
        if (r == null) 0L else Duration.between(
            OffsetDateTime.parse(r.optString("server_now")).toInstant(),
            OffsetDateTime.parse(r.optString(key)).toInstant()
        ).toMillis().coerceAtLeast(0L)
    } catch (_: Exception) { 0L }

    @JvmStatic fun caller(r: JSONObject?, role: String): Boolean =
        r != null && row(r) && role == r.optString("direction")

    @JvmStatic fun incoming(r: JSONObject?, role: String): Boolean =
        r != null && row(r) && r.optString("phase") == "ringing" &&
            !caller(r, role) && r.optBoolean("incoming") && duration(r, "ring_until") > 0L

    @JvmStatic fun winner(r: JSONObject?, id: String): Boolean =
        r != null && row(r) && id == r.optString("id") &&
            r.optString("phase") == "human" && r.optBoolean("mine")

    @JvmStatic fun fallback(r: JSONObject?, role: String): Boolean =
        r != null && row(r) && role == "buyer" && caller(r, role) &&
            r.optBoolean("mine") && r.optString("phase") == "ringing" && duration(r, "ring_until") == 0L

    @JvmStatic fun description(s: JSONObject?, type: String): Boolean {
        if (s == null || s.length() != 2 || type != s.optString("type") || s.opt("sdp") !is String) return false
        val v = s.optString("sdp")
        return v.length in 1..32000 && v.startsWith("v=0") && v.contains("m=audio ") &&
            !v.contains("m=video ") && !v.contains("m=application ")
    }

    @JvmStatic fun exact(r: JSONObject?, id: String, thread: String?): Boolean =
        r != null && row(r) && id == r.optString("id") &&
            (thread == null || thread == r.optString("thread_id"))
}
