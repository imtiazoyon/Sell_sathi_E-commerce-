package com.salessathi.market.qa

import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Saved sample addresses and delivery preview, not an actual shipping quote. */
object AddressPolicy {
    @JvmField val DISTRICTS = ("Bagerhat,Bandarban,Barguna,Barishal,Bhola,Bogura,Brahmanbaria,Chandpur,Chattogram,Chuadanga,Cox’s Bazar,Cumilla,Dhaka,Dinajpur,Faridpur,Feni,Gaibandha,Gazipur,Gopalganj,Habiganj,Jamalpur,Jashore,Jhalokati,Jhenaidah,Joypurhat,Khagrachhari,Khulna,Kishoreganj,Kurigram,Kushtia,Lakshmipur,Lalmonirhat,Madaripur,Magura,Manikganj,Meherpur,Moulvibazar,Munshiganj,Mymensingh,Naogaon,Narail,Narayanganj,Narsingdi,Natore,Netrokona,Nilphamari,Noakhali,Pabna,Panchagarh,Patuakhali,Pirojpur,Rajbari,Rajshahi,Rangamati,Rangpur,Satkhira,Shariatpur,Sherpur,Sirajganj,Sunamganj,Sylhet,Tangail,Thakurgaon,Chapainawabganj")
        .split(",").sorted().toTypedArray()
    @JvmField val FIELDS = arrayOf("name", "phone", "district", "area", "street", "postal", "notes")

    @JvmStatic fun str(j: JSONObject?, k: String): String =
        if (j == null || j.isNull(k)) "" else j.optString(k, "").trim { it <= ' ' }
    @JvmStatic fun length(s: String): Int = s.codePointCount(0, s.length)
    @JvmStatic fun between(s: String, min: Int, max: Int): Boolean = length(s) in min..max
    @JvmStatic fun valid(a: JSONObject?): Boolean {
        if (a == null || a.length() != FIELDS.size || FIELDS.any { a.opt(it) !is String }) return false
        return between(str(a, "name"), 2, 100) &&
            str(a, "phone").matches(Regex("01[3-9][0-9]{8}")) &&
            str(a, "district") in DISTRICTS &&
            between(str(a, "area"), 2, 100) && between(str(a, "street"), 5, 250) &&
            str(a, "postal").matches(Regex("([0-9]{4})?")) && between(str(a, "notes"), 0, 200)
    }
    @JvmStatic fun label(s: String?): Boolean =
        s != null && between(s.trim { it <= ' ' }, 1, 40) && !s.matches(Regex("""(?s).*\p{Cntrl}.*"""))
    @JvmStatic fun fee(district: String?): Long =
        if (district != null && district in DISTRICTS) if (district == "Dhaka") 60L else 120L else -1L
    @JvmStatic fun record(r: JSONObject?): Boolean {
        if (r == null || !label(str(r, "label")) || r.optInt("revision") < 1 || !valid(r.optJSONObject("address"))) return false
        return try { UUID.fromString(str(r, "id")).toString().equals(str(r, "id"), ignoreCase = true) }
        catch (_: Exception) { false }
    }
    @JvmStatic fun list(a: JSONArray?): List<JSONObject> {
        if (a == null || a.length() > 5) throw IllegalArgumentException("Invalid address response")
        val ids = hashSetOf<String>()
        return ArrayList((0 until a.length()).map { i ->
            val r = a.optJSONObject(i)
            if (r == null || !record(r) || !ids.add(str(r, "id"))) throw IllegalArgumentException("Invalid address response")
            r
        })
    }
    @JvmStatic fun sameAddress(a: JSONObject?, b: JSONObject?): Boolean =
        valid(a) && valid(b) && FIELDS.all { str(a, it) == str(b, it) }
    @JvmStatic fun current(selected: JSONObject?, fresh: JSONArray?): Boolean {
        if (selected == null || !record(selected)) return false
        return try {
            val r = list(fresh).firstOrNull { str(it, "id") == str(selected, "id") } ?: return false
            r.optInt("revision") == selected.optInt("revision") && sameAddress(r.optJSONObject("address"), selected.optJSONObject("address"))
        } catch (_: Exception) { false }
    }
}
