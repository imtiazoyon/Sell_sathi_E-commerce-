package com.salessathi.market.qa

/** Fixed, privacy-preserving diagnostic vocabulary; packets do not prove audibility. */
object CallDiagnosticPolicy {
    @JvmField val STAGES = arrayOf(
        "READY","PERMISSION","ROUTED","NETWORK","RTC_INIT","ADM","FACTORY","PEER","TRACK",
        "OFFER","ANSWER","LOCAL_SDP","REMOTE_SDP","GATHER","SIGNAL","ICE","RECORD","PLAYOUT",
        "PACKETS","MIC_INIT","MIC_START","MIC_ERROR","PLAY_INIT","PLAY_START","PLAY_ERROR",
        "ICE_TIMEOUT","SDP_ERROR","NETWORK_PERMISSION","NETWORK_UNAVAILABLE","JNI_ERROR",
        "ROUTE_ERROR","CALLBACK_ERROR","CALL_END"
    )

    @JvmStatic fun code(v: String?): String = if (v != null && v in STAGES) v else "CALLBACK_ERROR"

    @JvmStatic fun packets(m: Map<String, Any?>?, type: String?): Boolean {
        if (m == null || (m["kind"] != "audio" && m["mediaType"] != "audio")) return false
        val count = when (type) {
            "inbound-rtp" -> "bytesReceived"
            "outbound-rtp" -> "bytesSent"
            else -> return false
        }
        return try { java.lang.Double.parseDouble(m[count].toString()) > 0 } catch (_: Exception) { false }
    }

    @JvmStatic fun candidate(s: String?): Boolean =
        s != null && (s.startsWith("a=candidate:") || s.contains("\na=candidate:"))

    @JvmStatic fun status(incoming: Boolean, outgoing: Boolean, recording: Boolean, playing: Boolean): String =
        "Audio check · mic ${if (recording) "started" else "waiting"}" +
            " · output ${if (playing) "started" else "waiting"}" +
            " · outgoing ${if (outgoing) "packets" else "waiting"}" +
            " · incoming ${if (incoming) "packets" else "waiting"} (audibility not verified)"
}
