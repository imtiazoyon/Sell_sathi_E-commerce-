package com.salessathi.market.qa

/** Pure policy shared by UI and the wire client; no database or token exposure. */
object AuthPolicy {
    @JvmStatic fun verifiedRole(r: String?): Boolean = r == "buyer" || r == "admin"
    @JvmStatic fun validSnapshot(role: String?, email: String?): Boolean =
        verifiedRole(role) && email != null && email.contains("@") && email.trim { it <= ' ' }.isNotEmpty()
    @JvmStatic fun refreshNeeded(expires: Long, now: Long, force: Boolean): Boolean = force || expires <= now + 60
    @JvmStatic fun revoked(status: Int, code: String?): Boolean = status == 401 ||
        code in listOf("refresh_token_not_found", "refresh_token_already_used", "session_not_found", "invalid_grant")
    @JvmStatic fun denied(status: Int): Boolean = status == 401 || status == 403
    @JvmStatic fun validPassword(password: String?, registration: Boolean): Boolean =
        !password.isNullOrEmpty() && password.length <= 128 && (!registration || password.length >= 8)
    @JvmStatic fun next(requested: String?, role: String?): String {
        if (!verifiedRole(role)) return "login"
        if (requested == "chat" || requested == "account") return requested
        if (role == "buyer" && requested == "cart") return "cart"
        return if (role == "admin") "seller" else "store"
    }
}
