package app.lifemaker.school

import android.content.Context
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

object SimMissedCallBotDispatcher {
    private val networkExecutor = Executors.newSingleThreadExecutor()

    fun dispatchIfEligible(
        context: Context,
        rawPhone: String?,
        callerName: String = "",
        callerKind: String = "UNKNOWN",
        callType: String = "",
        direction: String = "INCOMING",
        durationSec: Int = 0
    ) {
        val appCtx = context.applicationContext
        if (!AppPrefs.isSimMissedCallBotEnabled(appCtx)) return

        val dirUpper = direction.trim().uppercase()
        if (dirUpper == "OUTGOING") return

        val typeUpper = callType.trim().uppercase()
        if (typeUpper == "OUTGOING") return
        val isMissedOrRejected =
            typeUpper == "MISSED" ||
                typeUpper == "REJECTED" ||
                (typeUpper == "INCOMING" && durationSec <= 0) ||
                (typeUpper.isEmpty() && durationSec <= 0)
        if (!isMissedOrRejected) return

        val kindUpper = callerKind.trim().uppercase()
        if (kindUpper == "STAFF") return
        if (kindUpper == "UNKNOWN" && !AppPrefs.isSimMissedCallBotIncludeUnknown(appCtx)) return

        val cleanPhone10 = AppPrefs.normalizePhoneMatchKey(rawPhone)
        if (cleanPhone10.length != 10 || !cleanPhone10.all { it.isDigit() }) return

        val botUrl = AppPrefs.getSimMissedCallBotUrl(appCtx)
        if (!botUrl.startsWith("https://", ignoreCase = true) && !botUrl.startsWith("http://", ignoreCase = true)) {
            return
        }

        if (!AppPrefs.tryAcquireSimMissedCallDispatchSlot(appCtx, cleanPhone10)) {
            return
        }

        val pin = AppPrefs.getSimMissedCallBotPin(appCtx)
        val slotId = AppPrefs.getSimMissedCallBotSlotId(appCtx)
        val cleanCallerName = callerName.trim().take(80)

        networkExecutor.execute {
            var conn: HttpURLConnection? = null
            try {
                val endpoint = URL("$botUrl/api/missed-call")
                conn = (endpoint.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 9000
                    readTimeout = 12000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                    if (pin.isNotEmpty()) {
                        setRequestProperty("x-bot-pin", pin)
                    }
                }
                val bodyJson = JSONObject().apply {
                    put("phone", cleanPhone10)
                    put("callerName", cleanCallerName)
                    put("slotId", slotId)
                    put("source", "PHONE_MISSED_CALL")
                }.toString()

                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                    writer.write(bodyJson)
                    writer.flush()
                }

                val code = conn.responseCode
                val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                val respText = if (stream != null) {
                    BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
                } else {
                    ""
                }
                val respJson = try { JSONObject(respText) } catch (_: Exception) { JSONObject() }
                val sent = respJson.optBoolean("sent", false) || respJson.optBoolean("ok", false)
                val reason = respJson.optString("reason", if (sent) "sent" else "http_$code")
                AppPrefs.recordSimMissedCallBotDispatchLog(
                    context = appCtx,
                    phone10 = cleanPhone10,
                    callerName = cleanCallerName,
                    status = if (sent) "SENT" else "SKIPPED",
                    reason = reason
                )
            } catch (e: Exception) {
                AppPrefs.recordSimMissedCallBotDispatchLog(
                    context = appCtx,
                    phone10 = cleanPhone10,
                    callerName = cleanCallerName,
                    status = "FAILED",
                    reason = e.message?.take(80) ?: "network_error"
                )
            } finally {
                try { conn?.disconnect() } catch (_: Exception) {}
            }
        }
    }
}
