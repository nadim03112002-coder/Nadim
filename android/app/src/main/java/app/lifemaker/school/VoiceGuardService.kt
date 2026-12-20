package app.lifemaker.school

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

class VoiceGuardService : Service() {

    private val running = AtomicBoolean(false)
    private val streamThreads = ConcurrentHashMap<String, Thread>()
    private val activeConnections = ConcurrentHashMap<String, HttpURLConnection>()

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopAllStreams()
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        if (!AppPrefs.isVoiceGuardEnabled(applicationContext)) {
            stopAllStreams()
            stopSelf()
            return START_NOT_STICKY
        }

        val notif = NotificationHelper.buildVoiceGuardForegroundNotification(applicationContext)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                FOREGROUND_NOTIFICATION_ID,
                notif,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            )
        } else {
            startForeground(FOREGROUND_NOTIFICATION_ID, notif)
        }

        running.set(true)
        syncStreams()
        return START_STICKY
    }

    override fun onDestroy() {
        running.set(false)
        stopAllStreams()
        super.onDestroy()
    }

    @Synchronized
    private fun syncStreams() {
        val desiredUserKeys = AppPrefs.getInboxKeys(applicationContext)
        val rawSchoolId = AppPrefs.getSchoolId(applicationContext)
        val safeSchoolId = if (rawSchoolId.isNotEmpty()) AppPrefs.sanitizeRtdbKey(rawSchoolId) else ""

        val desiredStreamIds = linkedSetOf<String>()
        desiredUserKeys.forEach { desiredStreamIds.add("user:$it") }
        if (safeSchoolId.isNotEmpty()) {
            desiredStreamIds.add("school:$safeSchoolId")
        }

        if (desiredStreamIds.isEmpty()) {
            stopAllStreams()
            return
        }

        // Stop streams no longer needed
        for (existingStreamId in streamThreads.keys.toList()) {
            if (!desiredStreamIds.contains(existingStreamId)) {
                stopStream(existingStreamId)
            }
        }

        // Start streams for newly synced student/user & school keys
        for (streamId in desiredStreamIds) {
            val currentThread = streamThreads[streamId]
            if (currentThread == null || !currentThread.isAlive) {
                if (streamId.startsWith("school:")) {
                    startStreamForSchool(streamId, streamId.removePrefix("school:"))
                } else {
                    startStreamForKey(streamId, streamId.removePrefix("user:"))
                }
            }
        }
    }

    private fun requestTokenRefreshFromUi() {
        try {
            sendBroadcast(Intent(ACTION_REFRESH_FIREBASE_AUTH_TOKEN).apply {
                setPackage(packageName)
            })
        } catch (_: Exception) {}
    }

    private fun startStreamForKey(streamId: String, inboxKey: String) {
        val worker = Thread({
            var backoffMs = 3_000L
            while (running.get() && AppPrefs.isVoiceGuardEnabled(applicationContext)) {
                var conn: HttpURLConnection? = null
                try {
                    val encodedOwner = URLEncoder.encode(inboxKey, "UTF-8")
                    val authToken = AppPrefs.getFirebaseAuthToken(applicationContext)
                    val authQuery = if (authToken.isNotEmpty()) "?auth=${URLEncoder.encode(authToken, "UTF-8")}" else ""
                    val streamUrl = URL("${BuildConfig.RTDB_BASE_URL.trimEnd('/')}/user_notifications/$encodedOwner.json$authQuery")
                    conn = (streamUrl.openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        setRequestProperty("Accept", "text/event-stream")
                        connectTimeout = 15_000
                        readTimeout = 70_000
                    }
                    activeConnections[streamId] = conn

                    val code = conn.responseCode
                    if (code == 401 || code == 403) {
                        requestTokenRefreshFromUi()
                        backoffMs = backoffMs.coerceAtLeast(15_000L)
                    } else if (code in 200..299) {
                        backoffMs = 3_000L
                        BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { reader ->
                            var eventName = ""
                            val dataBuf = StringBuilder()

                            while (running.get() && !Thread.currentThread().isInterrupted) {
                                val line = reader.readLine() ?: break
                                when {
                                    line.startsWith("event:") -> {
                                        eventName = line.substringAfter("event:").trim()
                                    }
                                    line.startsWith("data:") -> {
                                        dataBuf.append(line.substringAfter("data:").trim())
                                    }
                                    line.isEmpty() -> {
                                        if (dataBuf.isNotEmpty()) {
                                            handleSseEvent(inboxKey, isSchoolBroadcastStream = false, eventName = eventName, rawJson = dataBuf.toString())
                                            dataBuf.setLength(0)
                                        }
                                        eventName = ""
                                    }
                                }
                            }
                        }
                    }
                } catch (_: Exception) {
                    // Transient reconnect handled by backoff below
                } finally {
                    activeConnections.remove(streamId)
                    try { conn?.disconnect() } catch (_: Exception) {}
                }

                if (!running.get() || Thread.currentThread().isInterrupted) break
                try {
                    Thread.sleep(backoffMs)
                } catch (_: InterruptedException) {
                    break
                }
                backoffMs = (backoffMs * 2).coerceAtMost(30_000L)
            }
        }, "VoiceGuardSSE-user-$inboxKey")
        streamThreads[streamId] = worker
        worker.start()
    }

    private fun startStreamForSchool(streamId: String, schoolKey: String) {
        val worker = Thread({
            var backoffMs = 4_000L
            while (running.get() && AppPrefs.isVoiceGuardEnabled(applicationContext)) {
                var conn: HttpURLConnection? = null
                try {
                    val encodedSchool = URLEncoder.encode(schoolKey, "UTF-8")
                    val authToken = AppPrefs.getFirebaseAuthToken(applicationContext)
                    val authQuery = if (authToken.isNotEmpty()) "?auth=${URLEncoder.encode(authToken, "UTF-8")}" else ""
                    val streamUrl = URL("${BuildConfig.RTDB_BASE_URL.trimEnd('/')}/school_notifications/$encodedSchool.json$authQuery")
                    conn = (streamUrl.openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        setRequestProperty("Accept", "text/event-stream")
                        connectTimeout = 15_000
                        readTimeout = 70_000
                    }
                    activeConnections[streamId] = conn

                    val code = conn.responseCode
                    if (code == 401 || code == 403) {
                        requestTokenRefreshFromUi()
                        backoffMs = backoffMs.coerceAtLeast(15_000L)
                    } else if (code in 200..299) {
                        backoffMs = 4_000L
                        BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { reader ->
                            var eventName = ""
                            val dataBuf = StringBuilder()

                            while (running.get() && !Thread.currentThread().isInterrupted) {
                                val line = reader.readLine() ?: break
                                when {
                                    line.startsWith("event:") -> {
                                        eventName = line.substringAfter("event:").trim()
                                    }
                                    line.startsWith("data:") -> {
                                        dataBuf.append(line.substringAfter("data:").trim())
                                    }
                                    line.isEmpty() -> {
                                        if (dataBuf.isNotEmpty()) {
                                            handleSseEvent(schoolKey, isSchoolBroadcastStream = true, eventName = eventName, rawJson = dataBuf.toString())
                                            dataBuf.setLength(0)
                                        }
                                        eventName = ""
                                    }
                                }
                            }
                        }
                    }
                } catch (_: Exception) {
                    // Transient reconnect handled by backoff below
                } finally {
                    activeConnections.remove(streamId)
                    try { conn?.disconnect() } catch (_: Exception) {}
                }

                if (!running.get() || Thread.currentThread().isInterrupted) break
                try {
                    Thread.sleep(backoffMs)
                } catch (_: InterruptedException) {
                    break
                }
                backoffMs = (backoffMs * 2).coerceAtMost(35_000L)
            }
        }, "VoiceGuardSSE-school-$schoolKey")
        streamThreads[streamId] = worker
        worker.start()
    }

    private fun handleSseEvent(
        inboxKey: String,
        isSchoolBroadcastStream: Boolean,
        eventName: String,
        rawJson: String
    ) {
        if (eventName != "put" && eventName != "patch") return
        if (rawJson == "null") return

        try {
            val envelope = JSONObject(rawJson)
            val path = envelope.optString("path", "/")
            val dataObj = envelope.opt("data") ?: return
            if (dataObj == JSONObject.NULL) return

            if (path == "/" && dataObj is JSONObject) {
                // Either initial map of notifications OR a single notification pushed at root
                if (dataObj.has("title") && dataObj.has("id")) {
                    processNotificationObject(inboxKey, dataObj.optString("id"), dataObj, isSchoolBroadcastStream)
                } else {
                    val keys = dataObj.keys()
                    while (keys.hasNext()) {
                        val childKey = keys.next()
                        val item = dataObj.optJSONObject(childKey) ?: continue
                        processNotificationObject(inboxKey, childKey, item, isSchoolBroadcastStream)
                    }
                }
            } else if (dataObj is JSONObject) {
                val childKey = path.trim('/').substringBefore('/')
                processNotificationObject(inboxKey, childKey, dataObj, isSchoolBroadcastStream)
            }
        } catch (_: Exception) {}
    }

    private fun isCurrentDeviceIntendedRecipient(item: JSONObject): Boolean {
        val myKeys = buildSet {
            val uid = AppPrefs.getUserId(applicationContext)
            if (uid.isNotEmpty()) {
                add(uid)
                add(AppPrefs.sanitizeRtdbKey(uid))
            }
            AppPrefs.getStudentIds(applicationContext).forEach { sid ->
                if (sid.isNotEmpty()) {
                    add(sid)
                    add(AppPrefs.sanitizeRtdbKey(sid))
                }
            }
        }
        val senderIdsArr = item.optJSONArray("senderIds")
        if (senderIdsArr != null) {
            for (i in 0 until senderIdsArr.length()) {
                val s = senderIdsArr.optString(i, "").trim()
                if (s.isNotEmpty() && myKeys.contains(s)) {
                    return false
                }
            }
        }
        val senderId = item.optString("senderId", "").trim()
        if (senderId.isNotEmpty() && myKeys.contains(senderId) && !item.optBoolean("allowSelf", false)) {
            return false
        }
        val targetStudents = item.optJSONArray("studentIds")
        val targetUsers = item.optJSONArray("targetUserIds")
        val hasExplicitStudents = targetStudents != null && targetStudents.length() > 0
        val hasExplicitUsers = targetUsers != null && targetUsers.length() > 0
        if (!hasExplicitStudents && !hasExplicitUsers) {
            return true
        }
        if (targetStudents != null) {
            for (i in 0 until targetStudents.length()) {
                val sid = targetStudents.optString(i, "").trim()
                if (sid == "all" || (sid.isNotEmpty() && myKeys.contains(sid))) return true
            }
        }
        if (targetUsers != null) {
            for (i in 0 until targetUsers.length()) {
                val uid = targetUsers.optString(i, "").trim()
                if (uid.isNotEmpty() && myKeys.contains(uid)) return true
            }
        }
        return item.optBoolean("schoolBroadcast", false) || item.optBoolean("classBroadcast", false)
    }

    private fun processNotificationObject(
        inboxKey: String,
        notifKey: String,
        item: JSONObject,
        isSchoolBroadcastStream: Boolean = false
    ) {
        val notifId = item.optString("id").takeIf { it.isNotBlank() } ?: notifKey
        if (notifId.isBlank()) return

        val senderDeviceId = item.optString("senderDeviceId").trim()
        if (senderDeviceId.isNotEmpty() && senderDeviceId == AppPrefs.getOrCreateDeviceId(applicationContext)) {
            if (!isSchoolBroadcastStream) deleteProcessedNotification(inboxKey, notifKey)
            return
        }

        val timestamp = item.optLong("timestamp", 0L)
        val ageMs = System.currentTimeMillis() - timestamp
        val maxAgeMs = if (isSchoolBroadcastStream) 5L * 60L * 1000L else 30L * 60L * 1000L
        if (timestamp > 0L && ageMs > maxAgeMs) {
            if (!isSchoolBroadcastStream) deleteProcessedNotification(inboxKey, notifKey)
            return
        }
        if (isSchoolBroadcastStream && timestamp <= 0L) {
            return
        }
        if (isSchoolBroadcastStream && !isCurrentDeviceIntendedRecipient(item)) {
            return
        }

        if (!AppPrefs.markNotifSeenIfNew(applicationContext, notifId)) {
            return
        }

        val title = item.optString("title").ifBlank { getString(R.string.app_name) }
        val body = item.optString("body")
        val targetUrl = item.optString("url")

        val voiceSpeakRaw = item.opt("voiceSpeak")?.toString()?.trim()?.lowercase().orEmpty()
        val threadType = item.optString("threadType").trim().uppercase()
        val notifType = item.optString("type").trim().uppercase()
        val isIncomingCall = notifType == "CALL_INCOMING"
        val isCallControlClear =
            notifType == "CALL_CANCELLED" || notifType == "CALL_ENDED" || notifType == "CALL_ACCEPTED"
        val isWalkieMsg = notifType == "WALKIE_VOICE" || notifType == "WALKIE_TTS"
        val voiceExplicitlyOff = voiceSpeakRaw == "false" || voiceSpeakRaw == "0"

        val extraObj = item.optJSONObject("extraData")
        fun getExtraOrRoot(key: String): String {
            val fromExtra = extraObj?.optString(key, "")?.trim().orEmpty()
            return if (fromExtra.isNotEmpty()) fromExtra else item.optString(key, "").trim()
        }

        if (isCallControlClear) {
            val resolvedCallId = getExtraOrRoot("callId").ifBlank {
                try {
                    android.net.Uri.parse(targetUrl).getQueryParameter("callId").orEmpty().trim()
                } catch (_: Exception) {
                    ""
                }
            }
            VoiceAnnouncer.stopSpeaking()
            if (resolvedCallId.isNotEmpty()) {
                NotificationHelper.cancelNstaCallNotification(applicationContext, resolvedCallId)
            }
            NotificationHelper.cancelNstaCallNotification(applicationContext, notifId)
            val reason = getExtraOrRoot("reason").lowercase()
            if (notifType == "CALL_CANCELLED" && reason == "missed") {
                val callerName = getExtraOrRoot("callerName").ifBlank { title }
                val callerRole = getExtraOrRoot("callerRole")
                val schoolName = getExtraOrRoot("schoolName").ifBlank { "School" }
                val callType = getExtraOrRoot("callType").ifBlank { "voice" }
                val missedObj = JSONObject().apply {
                    put("callId", resolvedCallId)
                    put("callerName", callerName)
                    put("callerRole", callerRole)
                    put("schoolName", schoolName)
                    put("callType", callType)
                    put("phase", "missed")
                    put("statusText", "Call miss ho gayi — wapas call karne ke liye tap karein")
                    put("url", targetUrl.ifBlank { "/?schoolPortal=1&schoolTab=messenger" })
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
            deleteProcessedNotification(inboxKey, notifKey)
            return
        }

        if (isWalkieMsg) {
            if (AppPrefs.isWithinWalkieSchoolHoursNow(applicationContext)) {
                val audioB64 = item.optString("walkieAudioBase64", "")
                val mimeType = item.optString("walkieMimeType", "audio/webm")
                val spokenText = item.optString("walkieSpeechText", "").ifBlank { "$title. $body" }
                if (AppPrefs.isWalkieAutoPlayEnabled(applicationContext)) {
                    VoiceAnnouncer.playWalkieMessage(
                        context = applicationContext,
                        audioBase64 = audioB64,
                        mimeType = mimeType,
                        fallbackText = spokenText,
                        dedupeKey = notifId
                    )
                }
                NotificationHelper.showVoiceNotification(
                    context = applicationContext,
                    notifKey = notifId,
                    title = title,
                    body = body,
                    deepLinkUrl = targetUrl.ifBlank { "/?openWalkie=1" }
                )
            }
        } else if (isIncomingCall) {
            val extraCallId = getExtraOrRoot("callId")
            val isNstaCall = targetUrl.contains("callId=") || extraCallId.isNotBlank()
            val resolvedCallId = extraCallId.ifBlank {
                try {
                    android.net.Uri.parse(targetUrl).getQueryParameter("callId").orEmpty().trim()
                } catch (_: Exception) {
                    notifId
                }.ifBlank { notifId }
            }
            val callerName = getExtraOrRoot("callerName").ifBlank { item.optString("senderName").trim() }.ifBlank { title }
            val callerRole = getExtraOrRoot("callerRole")
            val schoolName = getExtraOrRoot("schoolName").ifBlank { "School" }
            val callType = getExtraOrRoot("callType").lowercase().ifBlank {
                if (title.contains("video", ignoreCase = true) || body.contains("video", ignoreCase = true) || body.contains("वीडियो")) "video" else "voice"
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
                val resolvedDeepLink = targetUrl.ifBlank { "/?schoolPortal=1&schoolTab=messenger&callId=$resolvedCallId" }
                val overlayJson = JSONObject().apply {
                    put("callId", resolvedCallId)
                    put("callerName", callerName)
                    put("callerRole", callerRole)
                    put("schoolName", schoolName)
                    put("callType", callType)
                    put("phase", "ringing_incoming")
                    put("statusText", body.ifBlank { if (callType == "video") "Incoming Video Call" else "Incoming Voice Call" })
                    put("url", resolvedDeepLink)
                }
                ParentCallOverlayService.showNstaCall(applicationContext, overlayJson)
                NotificationHelper.showIncomingNstaCallNotification(
                    context = applicationContext,
                    notifKey = notifId,
                    title = title,
                    body = body,
                    deepLinkUrl = resolvedDeepLink,
                    explicitCallId = resolvedCallId
                )
                try {
                    sendBroadcast(Intent(ParentCallOverlayService.ACTION_NSTA_CALL_NATIVE_ACTION).apply {
                        setPackage(packageName)
                        putExtra(ParentCallOverlayService.EXTRA_NSTA_CALL_ID, resolvedCallId)
                        putExtra(ParentCallOverlayService.EXTRA_NATIVE_ACTION, "incoming_push")
                        putExtra(ParentCallOverlayService.EXTRA_NATIVE_CALL_URL, resolvedDeepLink)
                    })
                } catch (_: Exception) {}
            } else {
                NotificationHelper.showIncomingCallerBanner(
                    context = applicationContext,
                    notifKey = notifId,
                    title = title,
                    body = body
                )
            }
        } else {
            val isChatThread =
                threadType == "TEACHER_CHAT" ||
                threadType == "STUDENT_CHAT" ||
                targetUrl.contains("subTab=teacher") ||
                targetUrl.contains("subTab=friend")
            val suppressVoice =
                voiceExplicitlyOff ||
                (isChatThread && !AppPrefs.isMessengerVoiceEnabled(applicationContext))

            val (safeTitle, safeBody) = AppPrefs.formatPrivacySafeFeeNotification(
                context = applicationContext,
                type = notifType,
                title = title,
                body = body,
                monthLabel = getExtraOrRoot("monthLabel"),
                dueDate = getExtraOrRoot("dueDate"),
                slipType = getExtraOrRoot("slipType"),
                audience = getExtraOrRoot("audience"),
                userId = getExtraOrRoot("userId")
            )
            if (!suppressVoice) {
                VoiceAnnouncer.speak(
                    context = applicationContext,
                    title = safeTitle,
                    body = safeBody,
                    dedupeKey = notifId
                )
            }

            NotificationHelper.showVoiceNotification(
                context = applicationContext,
                notifKey = notifId,
                title = safeTitle,
                body = safeBody,
                deepLinkUrl = targetUrl
            )
        }

        if (!isSchoolBroadcastStream) {
            deleteProcessedNotification(inboxKey, notifKey)
        }
    }

    private fun deleteProcessedNotification(inboxKey: String, notifKey: String) {
        if (notifKey.isBlank()) return
        try {
            val encodedOwner = URLEncoder.encode(inboxKey, "UTF-8")
            val encodedKey = URLEncoder.encode(notifKey, "UTF-8")
            val authToken = AppPrefs.getFirebaseAuthToken(applicationContext)
            val authQuery = if (authToken.isNotEmpty()) "?auth=${URLEncoder.encode(authToken, "UTF-8")}" else ""
            val url = URL("${BuildConfig.RTDB_BASE_URL.trimEnd('/')}/user_notifications/$encodedOwner/$encodedKey.json$authQuery")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "DELETE"
                connectTimeout = 5000
                readTimeout = 5000
            }
            conn.responseCode
            conn.disconnect()
        } catch (_: Exception) {}
    }

    private fun stopStream(key: String) {
        try { activeConnections.remove(key)?.disconnect() } catch (_: Exception) {}
        try { streamThreads.remove(key)?.interrupt() } catch (_: Exception) {}
    }

    private fun stopAllStreams() {
        for (key in activeConnections.keys.toList()) {
            try { activeConnections.remove(key)?.disconnect() } catch (_: Exception) {}
        }
        for (key in streamThreads.keys.toList()) {
            try { streamThreads.remove(key)?.interrupt() } catch (_: Exception) {}
        }
    }

    companion object {
        private const val FOREGROUND_NOTIFICATION_ID = 4102
        const val ACTION_START_OR_SYNC = "app.lifemaker.school.VOICE_GUARD_SYNC"
        const val ACTION_STOP = "app.lifemaker.school.VOICE_GUARD_STOP"
        const val ACTION_REFRESH_FIREBASE_AUTH_TOKEN = "app.lifemaker.school.REFRESH_FIREBASE_AUTH_TOKEN"

        fun startOrUpdate(context: Context) {
            if (!AppPrefs.isVoiceGuardEnabled(context)) return
            if (AppPrefs.getInboxKeys(context).isEmpty() && AppPrefs.getSchoolId(context).isEmpty()) return
            val intent = Intent(context, VoiceGuardService::class.java).apply {
                action = ACTION_START_OR_SYNC
            }
            try {
                ContextCompat.startForegroundService(context, intent)
            } catch (_: Exception) {}
        }

        fun stop(context: Context) {
            val intent = Intent(context, VoiceGuardService::class.java).apply {
                action = ACTION_STOP
            }
            try {
                context.startService(intent)
            } catch (_: Exception) {}
        }
    }
}
