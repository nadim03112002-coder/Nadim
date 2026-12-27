package app.lifemaker.school

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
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

        val cleanCallerName = callerName.trim().take(80)
        if (!isInternetAvailable(appCtx)) {
            AppPrefs.enqueuePendingSimMissedCall(appCtx, cleanPhone10, cleanCallerName, kindUpper)
            AppPrefs.recordSimMissedCallBotDispatchLog(
                context = appCtx,
                phone10 = cleanPhone10,
                callerName = cleanCallerName,
                status = "QUEUED_OFFLINE",
                reason = "offline_queued_for_whatsapp"
            )
            PendingMissedCallFlushJobService.schedule(appCtx)
            return
        }

        networkExecutor.execute {
            val outcome = executeDispatchSync(appCtx, cleanPhone10, cleanCallerName, kindUpper, queueOnFailure = true)
            if (outcome == DispatchOutcome.RETRY_LATER) {
                PendingMissedCallFlushJobService.schedule(appCtx)
            } else if (outcome == DispatchOutcome.RETRY_SCHOOL_HOURS) {
                PendingMissedCallFlushJobService.scheduleDelayed(appCtx, 30L * 60L * 1000L)
            }
        }
    }

    fun flushPendingQueue(context: Context, onComplete: ((hasRemaining: Boolean) -> Unit)? = null) {
        val appCtx = context.applicationContext
        if (!AppPrefs.isSimMissedCallBotEnabled(appCtx)) {
            onComplete?.invoke(false)
            return
        }
        val pending = AppPrefs.getPendingSimMissedCalls(appCtx)
        if (pending.isEmpty()) {
            onComplete?.invoke(false)
            return
        }
        if (!isInternetAvailable(appCtx)) {
            PendingMissedCallFlushJobService.schedule(appCtx)
            onComplete?.invoke(true)
            return
        }

        networkExecutor.execute {
            var needsSchoolHourDelay = false
            var needsNetworkRetry = false
            val snapshot = AppPrefs.getPendingSimMissedCalls(appCtx)
            for (item in snapshot) {
                val phone10 = item.optString("phone", "")
                val callerName = item.optString("callerName", "")
                val callerKind = item.optString("callerKind", "UNKNOWN")
                if (phone10.length != 10) continue
                val outcome = executeDispatchSync(appCtx, phone10, callerName, callerKind, queueOnFailure = true)
                if (outcome == DispatchOutcome.RETRY_SCHOOL_HOURS) {
                    needsSchoolHourDelay = true
                } else if (outcome == DispatchOutcome.RETRY_LATER) {
                    needsNetworkRetry = true
                }
            }
            val remaining = AppPrefs.getPendingSimMissedCalls(appCtx).isNotEmpty()
            if (remaining) {
                if (needsSchoolHourDelay && !needsNetworkRetry) {
                    PendingMissedCallFlushJobService.scheduleDelayed(appCtx, 30L * 60L * 1000L)
                } else {
                    PendingMissedCallFlushJobService.schedule(appCtx, 15_000L)
                }
            }
            onComplete?.invoke(remaining)
        }
    }

    private enum class DispatchOutcome {
        DONE,
        RETRY_LATER,
        RETRY_SCHOOL_HOURS
    }

    private fun executeDispatchSync(
        appCtx: Context,
        cleanPhone10: String,
        cleanCallerName: String,
        callerKind: String,
        queueOnFailure: Boolean
    ): DispatchOutcome {
        val botUrl = AppPrefs.getSimMissedCallBotUrl(appCtx)
        if (botUrl.isEmpty()) return DispatchOutcome.DONE
        val pin = AppPrefs.getSimMissedCallBotPin(appCtx)
        val slotId = AppPrefs.getSimMissedCallBotSlotId(appCtx)

        var conn: HttpURLConnection? = null
        try {
            val endpoint = URL("$botUrl/api/missed-call")
            conn = (endpoint.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 20_000
                readTimeout = 45_000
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
            val isOutsideHours = reason.equals("outside_ist_school_hours", ignoreCase = true)
            val isSlotOffline = code == 503 || reason.contains("slot", ignoreCase = true) && !sent
            val isPermanentClientSkip = code in 400..499 && code != 429 && code != 408

            return if (sent) {
                AppPrefs.removePendingSimMissedCall(appCtx, cleanPhone10)
                AppPrefs.recordSimMissedCallBotDispatchLog(
                    context = appCtx,
                    phone10 = cleanPhone10,
                    callerName = cleanCallerName,
                    status = "SENT",
                    reason = reason
                )
                DispatchOutcome.DONE
            } else if (isOutsideHours) {
                if (queueOnFailure) {
                    AppPrefs.enqueuePendingSimMissedCall(appCtx, cleanPhone10, cleanCallerName, callerKind)
                }
                AppPrefs.recordSimMissedCallBotDispatchLog(
                    context = appCtx,
                    phone10 = cleanPhone10,
                    callerName = cleanCallerName,
                    status = "QUEUED_OFFLINE",
                    reason = "outside_ist_school_hours"
                )
                DispatchOutcome.RETRY_SCHOOL_HOURS
            } else if (isPermanentClientSkip || (code in 200..299 && !isSlotOffline)) {
                AppPrefs.removePendingSimMissedCall(appCtx, cleanPhone10)
                AppPrefs.recordSimMissedCallBotDispatchLog(
                    context = appCtx,
                    phone10 = cleanPhone10,
                    callerName = cleanCallerName,
                    status = "SKIPPED",
                    reason = reason
                )
                DispatchOutcome.DONE
            } else {
                if (queueOnFailure) {
                    AppPrefs.enqueuePendingSimMissedCall(appCtx, cleanPhone10, cleanCallerName, callerKind)
                }
                AppPrefs.recordSimMissedCallBotDispatchLog(
                    context = appCtx,
                    phone10 = cleanPhone10,
                    callerName = cleanCallerName,
                    status = "QUEUED_OFFLINE",
                    reason = reason
                )
                DispatchOutcome.RETRY_LATER
            }
        } catch (e: Exception) {
            if (queueOnFailure) {
                AppPrefs.enqueuePendingSimMissedCall(appCtx, cleanPhone10, cleanCallerName, callerKind)
            }
            AppPrefs.recordSimMissedCallBotDispatchLog(
                context = appCtx,
                phone10 = cleanPhone10,
                callerName = cleanCallerName,
                status = "QUEUED_OFFLINE",
                reason = e.message?.take(80) ?: "network_error"
            )
            return DispatchOutcome.RETRY_LATER
        } finally {
            try { conn?.disconnect() } catch (_: Exception) {}
        }
    }

    private fun isInternetAvailable(context: Context): Boolean {
        return try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                ?: return false
            val network = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(network) ?: return false
            val hasInternet = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            if (!hasInternet) return false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            } else {
                true
            }
        } catch (_: Exception) {
            false
        }
    }
}
