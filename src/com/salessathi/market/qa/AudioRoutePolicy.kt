package com.salessathi.market.qa

/** Pure route policy. The existing Java screen/API remains a JVM caller during migration. */
object AudioRoutePolicy {
    const val UNKNOWN = 0
    const val EARPIECE = 1
    const val SPEAKER = 2
    const val WIRED = 3
    const val BLUETOOTH = 4
    const val USB = 5
    const val OTHER = 6

    @JvmStatic fun proximity(active: Boolean, foreground: Boolean, available: Boolean, confirmed: Boolean, route: Int): Boolean =
        active && foreground && available && confirmed && route == EARPIECE

    @JvmStatic fun success(requested: Int, observed: Int, confirmed: Boolean): Boolean =
        confirmed && requested != UNKNOWN && requested == observed

    @JvmStatic fun selectionAllowed(running: Boolean, supported: Boolean): Boolean = running && supported

    @JvmStatic fun label(route: Int, confirmed: Boolean): String {
        if (!confirmed) return "Device default · physical route unverified"
        return when (route) {
            EARPIECE -> "Handset earpiece"
            SPEAKER -> "Loudspeaker"
            WIRED -> "Wired headset"
            BLUETOOTH -> "Bluetooth audio"
            USB -> "USB audio"
            OTHER -> "Other device route"
            else -> "Device default · route unavailable"
        }
    }
}
