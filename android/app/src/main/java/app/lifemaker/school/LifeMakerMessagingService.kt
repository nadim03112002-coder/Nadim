package app.lifemaker.school

import android.content.Intent
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors

class LifeMakerMessagingService : FirebaseMessagingService() {

    private val executor = Executors.newSingleThreadExecutor()

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        AppPrefs.setFcmToken(applicationContext, token)
        syncTokenToRtdbIfLoggedIn(token)

        val broadcast = Intent(ACTION_NEW_FCM_TOKEN).apply {
            setPackage(packageName)
            putExtra(EXTRA_FCM_TOKEN, token)
        }
        sendBroadcast(broadcast)
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)

        val data = remoteMessage.data
        val senderDeviceId = data["senderDeviceId"].orEmpty().trim()
        val myDeviceId = AppPrefs.getOrCreateDeviceId(applicationContext)
        if (senderDeviceId.isNotEmpty() && senderDeviceId == myDeviceId) {
            return
        }

        val title = data["title"]?.takeIf { it.isNotBlank() }
            ?: remoteMessage.notification?.title?.takeIf { it.isNotBlank() }
            ?: getString(R.string.app_name)

        val body = data["body"]?.takeIf { it.isNotBlank() }
            ?: remoteMessage.notification?.body.orEmpty()

        if (title.isBlank() && body.isBlank()) return

        val msgId = data["id"]?.takeIf { it.isNotBlank() }
            ?: remoteMessage.messageId
            ?: "fcm_${System.currentTimeMillis()}"

        val targetUrl = data["url"]

        if (!AppPrefs.markNotifSeenIfNew(applicationContext, msgId)) {
            return
        }

        val voiceSpeakRaw = data["voiceSpeak"]?.trim()?.lowercase().orEmpty()
        val threadType = data["threadType"]?.trim()?.uppercase().orEmpty()
        val notifType = data["type"]?.trim()?.uppercase().orEmpty()
        val isIncomingCall = notifType == "CALL_INCOMING"
        val isCallControlClear =
            notifType == "CALL_CANCELLED" || notifType == "CALL_ENDED" || notifType == "CALL_ACCEPTED"
        val isWalkieMsg = notifType == "WALKIE_VOICE" || notifType == "WALKIE_TTS"
        val isUpiProofAlert = notifType == "UPI_PAYMENT_PROOF"
        val isUpiProofResolved = notifType == "UPI_PROOF_RESOLVED"
        val voiceExplicitlyOff = voiceSpeakRaw == "false" || voiceSpeakRaw == "0"

        if (isCallControlClear) {
            val resolvedCallId = data["callId"].orEmpty().trim().ifBlank {
                try {
                    android.net.Uri.parse(targetUrl.orEmpty()).getQueryParameter("callId").orEmpty().trim()
                } catch (_: Exception) {
                    ""
                }
            }
            VoiceAnnouncer.stopSpeaking()
            if (resolvedCallId.isNotEmpty()) {
                NotificationHelper.cancelNstaCallNotification(applicationContext, resolvedCallId)
            }
            NotificationHelper.cancelNstaCallNotification(applicationContext, msgId)
            val reason = data["reason"]?.trim()?.lowercase().orEmpty()
            if (notifType == "CALL_CANCELLED" && reason == "missed") {
                val callerName = data["callerName"].orEmpty().ifBlank { title }
                val callerRole = data["callerRole"].orEmpty()
                val schoolName = data["schoolName"].orEmpty().ifBlank { "School" }
                val callType = data["callType"].orEmpty().ifBlank { "voice" }
                val missedObj = JSONObject().apply {
                    put("callId", resolvedCallId)
                    put("callerName", callerName)
                    put("callerRole", callerRole)
                    put("schoolName", schoolName)
                    put("callType", callType)
                    put("phase", "missed")
                    put("statusText", "Call miss ho gayi — wapas call karne ke liye tap karein")
                    put("url", targetUrl ?: "/?schoolPortal=1&schoolTab=messenger")
                }
                ParentCallOverlayService.showNstaCall(applicationContext, missedObj)
            } else {
                ParentCallOverlayService.hideNstaCall(applicationContext, resolvedCallId)
            }
            try {
                sendBroadcast(Intent(ParentCallOverlayService.ACTION_NSTA_CALL_NATIVE_ACTION).apply {
                    setPackage(packageName)
                    putExtra(ParentCallOverlayService.EXTRA_NSTA_CALL_ID, resolvedCallId)
                    putExtra(
                        ParentCallOverlayService.EXTRA_NATIVE_ACTION,
                        when (notifType) {
                            "CALL_ACCEPTED" -> "remote_accepted"
                            "CALL_CANCELLED" -> "remote_cancelled"
                            else -> "remote_ended"
                        }
                    )
                })
            } catch (_: Exception) {}
            return
        }

        if (isUpiProofResolved) {
            val resolvedId = data["proofId"].orEmpty().trim()
            if (resolvedId.isNotEmpty()) {
                UpiProofOverlayService.removeProof(applicationContext, resolvedId)
            }
            return
        }

        if (isUpiProofAlert) {
            val proofObj = JSONObject().apply {
                put("proofId", data["proofId"].orEmpty().ifBlank { msgId })
                put("schoolId", data["schoolId"].orEmpty())
                put("studentName", data["studentName"].orEmpty().ifBlank { "Student" })
                put("monthLabel", data["monthLabel"].orEmpty())
                put("amount", data["amount"].orEmpty().ifBlank { "0" })
                put("billedAmount", data["billedAmount"].orEmpty().ifBlank { data["amount"].orEmpty().ifBlank { "0" } })
                put("utrNumber", data["utrNumber"].orEmpty())
                put("paidTime", data["paidTime"].orEmpty())
                put("familySummary", data["familySummary"].orEmpty())
                put("screenshotUrl", data["screenshotUrl"].orEmpty())
            }
            UpiProofOverlayService.enqueueAndShow(applicationContext, proofObj)
            val totalPending = AppPrefs.getPendingUpiProofsList(applicationContext).size.coerceAtLeast(1)
            if (!voiceExplicitlyOff) {
                VoiceAnnouncer.speak(
                    context = applicationContext,
                    title = title,
                    body = body,
                    dedupeKey = msgId
                )
            }
            NotificationHelper.showUpiProofOngoingNotification(
                context = applicationContext,
                proof = proofObj,
                pendingCount = totalPending
            )
            return
        }

        if (isWalkieMsg) {
            if (AppPrefs.isWithinWalkieSchoolHoursNow(applicationContext)) {
                val audioB64 = data["walkieAudioBase64"].orEmpty()
                val mimeType = data["walkieMimeType"].orEmpty().ifBlank { "audio/webm" }
                val spokenText = data["walkieSpeechText"]?.takeIf { it.isNotBlank() } ?: "$title. $body"
                if (AppPrefs.isWalkieAutoPlayEnabled(applicationContext)) {
                    VoiceAnnouncer.playWalkieMessage(
                        context = applicationContext,
                        audioBase64 = audioB64,
                        mimeType = mimeType,
                        fallbackText = spokenText,
                        dedupeKey = msgId
                    )
                }
                NotificationHelper.showVoiceNotification(
                    context = applicationContext,
                    notifKey = msgId,
                    title = title,
                    body = body,
                    deepLinkUrl = targetUrl?.takeIf { it.isNotBlank() } ?: "/?openWalkie=1"
                )
            }
        } else if (isIncomingCall) {
            val isNstaCall = targetUrl.orEmpty().contains("callId=") || data["callId"].orEmpty().isNotBlank()
            val resolvedCallId = data["callId"].orEmpty().trim().ifBlank {
                try {
                    android.net.Uri.parse(targetUrl.orEmpty()).getQueryParameter("callId").orEmpty().trim()
                } catch (_: Exception) {
                    msgId
                }
            }
            val callerName = data["callerName"].orEmpty().trim().ifBlank { title }
            val callerRole = data["callerRole"].orEmpty().trim()
            val schoolName = data["schoolName"].orEmpty().trim().ifBlank { "School" }
            val callType = data["callType"].orEmpty().trim().lowercase().ifBlank {
                if (title.contains("video", ignoreCase = true) || body.contains("video", ignoreCase = true)) "video" else "voice"
            }
            if (!voiceExplicitlyOff && AppPrefs.isCallerVoiceAnnounceEnabled(applicationContext)) {
                val speechText = VoiceAnnouncer.buildNstaIncomingCallSpeech(
                    schoolName = schoolName,
                    callerName = callerName,
                    callerRole = callerRole,
                    callType = if (isNstaCall) callType else "sim"
                )
                VoiceAnnouncer.speakIncomingCall(
                    context = applicationContext,
                    rawText = speechText,
                    dedupeKey = "call_${resolvedCallId}",
                    bypassGlobalCooldown = true
                )
            }
            if (isNstaCall) {
                val overlayJson = JSONObject().apply {
                    put("callId", resolvedCallId)
                    put("callerName", callerName)
                    put("callerRole", callerRole)
                    put("schoolName", schoolName)
                    put("callType", callType)
                    put("phase", "ringing_incoming")
                    put("statusText", body.ifBlank { if (callType == "video") "Incoming Video Call" else "Incoming Voice Call" })
                    put("url", targetUrl ?: "/?schoolPortal=1&schoolTab=messenger&callId=$resolvedCallId")
                }
                ParentCallOverlayService.showNstaCall(applicationContext, overlayJson)
                NotificationHelper.showIncomingNstaCallNotification(
                    context = applicationContext,
                    notifKey = msgId,
                    title = title,
                    body = body,
                    deepLinkUrl = targetUrl,
                    explicitCallId = resolvedCallId
                )
                try {
                    sendBroadcast(Intent(ParentCallOverlayService.ACTION_NSTA_CALL_NATIVE_ACTION).apply {
                        setPackage(packageName)
                        putExtra(ParentCallOverlayService.EXTRA_NSTA_CALL_ID, resolvedCallId)
                        putExtra(ParentCallOverlayService.EXTRA_NATIVE_ACTION, "incoming_push")
                        putExtra(
                            ParentCallOverlayService.EXTRA_NATIVE_CALL_URL,
                            targetUrl ?: "/?schoolPortal=1&schoolTab=messenger&callId=$resolvedCallId"
                        )
                    })
                } catch (_: Exception) {}
            } else {
                NotificationHelper.showIncomingCallerBanner(
                    context = applicationContext,
                    notifKey = msgId,
                    title = title,
                    body = body
                )
            }
        } else {
            val isChatThread =
                threadType == "TEACHER_CHAT" ||
                threadType == "STUDENT_CHAT" ||
                targetUrl.orEmpty().contains("subTab=teacher") ||
                targetUrl.orEmpty().contains("subTab=friend")
            val suppressVoice =
                voiceExplicitlyOff ||
                (isChatThread && !AppPrefs.isMessengerVoiceEnabled(applicationContext))

            val (safeTitle, safeBody) = AppPrefs.formatPrivacySafeFeeNotification(
                context = applicationContext,
                type = notifType,
                title = title,
                body = body,
                monthLabel = data["monthLabel"].orEmpty(),
                dueDate = data["dueDate"].orEmpty(),
                slipType = data["slipType"].orEmpty(),
                audience = data["audience"].orEmpty(),
                userId = data["userId"].orEmpty()
            )
            if (!suppressVoice) {
                VoiceAnnouncer.speak(
                    context = applicationContext,
                    title = safeTitle,
                    body = safeBody,
                    dedupeKey = msgId
                )
            }

            val wantsFullScreen =
                data["fullScreen"].orEmpty().trim().lowercase() in setOf("1", "true", "yes") ||
                notifType == "FULL_SCREEN_NOTICE" ||
                notifType == "URGENT_FULL_SCREEN"

            val resolvedDeepLinkUrl = if (wantsFullScreen) {
                try {
                    val baseUri = android.net.Uri.parse(targetUrl?.takeIf { it.isNotBlank() } ?: "/?schoolPortal=1")
                    val b = baseUri.buildUpon()
                        .appendQueryParameter("fullScreen", "1")
                        .appendQueryParameter("notifTitle", safeTitle)
                        .appendQueryParameter("notifBody", safeBody)
                        .appendQueryParameter("notifType", notifType)
                    data["imageUrl"]?.takeIf { it.isNotBlank() }?.let { b.appendQueryParameter("notifImage", it) }
                    data["schoolName"]?.takeIf { it.isNotBlank() }?.let { b.appendQueryParameter("schoolName", it) }
                    b.build().toString()
                } catch (_: Exception) {
                    targetUrl
                }
            } else {
                targetUrl
            }

            NotificationHelper.showVoiceNotification(
                context = applicationContext,
                notifKey = msgId,
                title = safeTitle,
                body = safeBody,
                deepLinkUrl = resolvedDeepLinkUrl
            )
        }
    }

    private fun syncTokenToRtdbIfLoggedIn(token: String) {
        syncTokenForContext(applicationContext, token, executor)
    }

    companion object {
        const val ACTION_NEW_FCM_TOKEN = "app.lifemaker.school.NEW_FCM_TOKEN"
        const val EXTRA_FCM_TOKEN = "extra_fcm_token"
        private val sharedSyncExecutor = Executors.newSingleThreadExecutor()

        @JvmOverloads
        fun syncStoredTokenIfReady(context: android.content.Context, explicitToken: String? = null) {
            val token = explicitToken?.takeIf { it.isNotBlank() } ?: AppPrefs.getFcmToken(context)
            if (token.isNotBlank()) {
                syncTokenForContext(context.applicationContext, token, sharedSyncExecutor)
            }
        }

        private fun syncTokenForContext(
            context: android.content.Context,
            token: String,
            workerExecutor: java.util.concurrent.ExecutorService
        ) {
            val userId = AppPrefs.getUserId(context)
            val studentIds = AppPrefs.getStudentIds(context)
            val schoolId = AppPrefs.getSchoolId(context)
            val deviceId = AppPrefs.getOrCreateDeviceId(context)

            if (token.isBlank() || (userId.isEmpty() && studentIds.isEmpty())) return

            val keys = linkedSetOf<String>()
            if (userId.isNotEmpty()) keys.add(AppPrefs.sanitizeRtdbKey(userId))
            studentIds.forEach { keys.add(AppPrefs.sanitizeRtdbKey(it)) }

            val isoNow = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date())

            workerExecutor.execute {
                val authToken = AppPrefs.getFirebaseAuthToken(context)
                val authQuery = if (authToken.isNotEmpty()) "?auth=${URLEncoder.encode(authToken, "UTF-8")}" else ""

                // 1. Register on backend API (updates Supabase + RTDB with all student/staff aliases)
                if (authToken.isNotEmpty()) {
                    try {
                        val apiBase = BuildConfig.APP_BASE_URL.trimEnd('/')
                        val apiUrl = URL("$apiBase/api/fcm/register-token")
                        val apiConn = (apiUrl.openConnection() as HttpURLConnection).apply {
                            requestMethod = "POST"
                            connectTimeout = 8000
                            readTimeout = 8000
                            doOutput = true
                            setRequestProperty("Content-Type", "application/json")
                            setRequestProperty("Authorization", "Bearer $authToken")
                        }
                        val studentArr = org.json.JSONArray().apply {
                            studentIds.forEach { put(it) }
                        }
                        val apiBody = JSONObject().apply {
                            put("userId", userId.ifBlank { studentIds.firstOrNull() ?: "" })
                            put("token", token)
                            put("platform", "android_native")
                            put("deviceId", deviceId)
                            if (schoolId.isNotEmpty()) put("schoolId", schoolId)
                            if (studentIds.isNotEmpty()) {
                                put("studentId", studentIds.first())
                                put("studentIds", studentArr)
                            }
                        }
                        OutputStreamWriter(apiConn.outputStream, Charsets.UTF_8).use { writer ->
                            writer.write(apiBody.toString())
                        }
                        apiConn.responseCode
                        apiConn.disconnect()
                    } catch (_: Exception) {}
                }

                // 2. Direct RTDB sync with auth token if available
                val base = BuildConfig.RTDB_BASE_URL.trimEnd('/')
                for (k in keys) {
                    try {
                        val encodedKey = URLEncoder.encode("${k}__android", "UTF-8")
                        val url = URL("$base/fcm_tokens/$encodedKey.json$authQuery")
                        val conn = (url.openConnection() as HttpURLConnection).apply {
                            requestMethod = "PUT"
                            connectTimeout = 8000
                            readTimeout = 8000
                            doOutput = true
                            setRequestProperty("Content-Type", "application/json")
                        }
                        val payload = JSONObject().apply {
                            put("token", token)
                            put("platform", "android_native")
                            put("updatedAt", isoNow)
                            put("deviceId", deviceId)
                            if (userId.isNotEmpty()) put("userId", userId)
                            if (schoolId.isNotEmpty()) put("schoolId", schoolId)
                            if (studentIds.isNotEmpty()) {
                                put("studentId", if (studentIds.contains(k)) k else studentIds.first())
                            }
                        }
                        OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                            writer.write(payload.toString())
                        }
                        conn.responseCode
                        conn.disconnect()
                    } catch (_: Exception) {}
                }
            }
        }
    }
}
