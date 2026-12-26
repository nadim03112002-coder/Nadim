package app.lifemaker.school

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.MediaScannerConnection
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.widget.Toast
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

class WebAppBridge(private val activity: MainActivity) {

    @Volatile
    var isTrustedHostActive: Boolean = true

    @JavascriptInterface
    fun isNativeApp(): Boolean = true

    @JavascriptInterface
    fun getBatteryStatus(): String {
        if (!isTrustedHostActive) return """{"supported":false,"level":-1,"charging":false}"""
        return try {
            val batteryIntent: Intent? = activity.registerReceiver(
                null,
                IntentFilter(Intent.ACTION_BATTERY_CHANGED)
            )
            val rawLevel = batteryIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
            val scale = batteryIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
            val pct = if (rawLevel >= 0 && scale > 0) {
                ((rawLevel * 100f) / scale.toFloat()).toInt().coerceIn(0, 100)
            } else {
                val bm = activity.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
                bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)?.coerceIn(0, 100) ?: -1
            }
            val status = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
            val plugged = batteryIntent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
            val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                status == BatteryManager.BATTERY_STATUS_FULL ||
                plugged != 0
            JSONObject().apply {
                put("supported", pct >= 0)
                put("level", pct)
                put("charging", isCharging)
            }.toString()
        } catch (_: Exception) {
            """{"supported":false,"level":-1,"charging":false}"""
        }
    }

    @JavascriptInterface
    fun getNativeFcmToken(): String {
        if (!isTrustedHostActive) return ""
        return AppPrefs.getFcmToken(activity.applicationContext)
    }

    @JavascriptInterface
    fun getPersistentDeviceId(): String {
        if (!isTrustedHostActive) return ""
        return AppPrefs.getPersistentHardwareDeviceId(activity.applicationContext)
    }

    @JavascriptInterface
    fun isVoiceGuardEnabled(): Boolean {
        if (!isTrustedHostActive) return false
        return AppPrefs.isVoiceGuardEnabled(activity.applicationContext)
    }

    @JavascriptInterface
    fun setVoiceGuardEnabled(enabled: Boolean) {
        if (!isTrustedHostActive) return
        AppPrefs.setVoiceGuardEnabled(activity.applicationContext, enabled)
        activity.runOnUiThread {
            if (enabled) {
                VoiceGuardService.startOrUpdate(activity.applicationContext)
            } else {
                VoiceGuardService.stop(activity.applicationContext)
            }
        }
    }

    @JavascriptInterface
    fun speakNativeVoice(text: String, dedupeKey: String?) {
        if (!isTrustedHostActive) return
        VoiceAnnouncer.speakDirect(activity.applicationContext, text, dedupeKey)
    }

    @JavascriptInterface
    fun showNativeNotification(
        notifId: String?,
        title: String?,
        body: String?,
        deepLinkUrl: String?
    ) {
        if (!isTrustedHostActive) return
        val ctx = activity.applicationContext
        val cleanTitle = title?.trim().orEmpty()
        val cleanBody = body?.trim().orEmpty()
        if (cleanTitle.isEmpty() && cleanBody.isEmpty()) return
        val cleanId = notifId?.trim().orEmpty().ifBlank { "web_${System.currentTimeMillis()}" }
        if (!AppPrefs.markNotifSeenIfNew(ctx, cleanId)) return
        NotificationHelper.showVoiceNotification(
            context = ctx,
            notifKey = cleanId,
            title = cleanTitle,
            body = cleanBody,
            deepLinkUrl = deepLinkUrl
        )
    }

    @JavascriptInterface
    fun isMessengerVoiceEnabled(): Boolean {
        if (!isTrustedHostActive) return false
        return AppPrefs.isMessengerVoiceEnabled(activity.applicationContext)
    }

    @JavascriptInterface
    fun setMessengerVoiceEnabled(enabled: Boolean) {
        if (!isTrustedHostActive) return
        AppPrefs.setMessengerVoiceEnabled(activity.applicationContext, enabled)
    }

    @JavascriptInterface
    fun speakNativeIncomingCall(text: String, dedupeKey: String?) {
        if (!isTrustedHostActive) return
        if (!AppPrefs.isCallerVoiceAnnounceEnabled(activity.applicationContext)) return
        VoiceAnnouncer.speakIncomingCall(
            context = activity.applicationContext,
            rawText = text,
            dedupeKey = dedupeKey,
            bypassGlobalCooldown = true
        )
    }

    @JavascriptInterface
    fun stopNativeVoice() {
        if (!isTrustedHostActive) return
        VoiceAnnouncer.stopSpeaking()
    }

    @JavascriptInterface
    fun syncSchoolCallerDirectory(jsonStr: String?): Int {
        if (!isTrustedHostActive) return 0
        val clean = jsonStr?.trim().orEmpty()
        if (clean.isEmpty()) return 0
        val count = AppPrefs.saveCallerDirectoryJson(activity.applicationContext, clean)
        activity.runOnUiThread {
            activity.pushCallerIdStatusToWebView()
        }
        return count
    }

    @JavascriptInterface
    fun isCallerVoiceAnnounceEnabled(): Boolean {
        if (!isTrustedHostActive) return false
        return AppPrefs.isCallerVoiceAnnounceEnabled(activity.applicationContext)
    }

    @JavascriptInterface
    fun setCallerVoiceAnnounceEnabled(enabled: Boolean) {
        if (!isTrustedHostActive) return
        AppPrefs.setCallerVoiceAnnounceEnabled(activity.applicationContext, enabled)
        if (!enabled) {
            VoiceAnnouncer.stopSpeaking()
        }
        activity.runOnUiThread {
            activity.pushCallerIdStatusToWebView()
        }
    }

    @JavascriptInterface
    fun isParentFeeAmountVoiceEnabled(): Boolean {
        if (!isTrustedHostActive) return false
        return AppPrefs.isParentFeeAmountVoiceEnabled(activity.applicationContext)
    }

    @JavascriptInterface
    fun setParentFeeAmountVoiceEnabled(enabled: Boolean) {
        if (!isTrustedHostActive) return
        AppPrefs.setParentFeeAmountVoiceEnabled(activity.applicationContext, enabled)
        activity.runOnUiThread {
            activity.pushCallerIdStatusToWebView()
        }
    }

    @JavascriptInterface
    fun setParentCallerIdOptions(jsonStr: String?) {
        if (!isTrustedHostActive) return
        val clean = jsonStr?.trim().orEmpty()
        if (clean.isEmpty()) return
        AppPrefs.saveParentCallerIdOptions(activity.applicationContext, clean)
        activity.runOnUiThread {
            activity.pushCallerIdStatusToWebView()
        }
    }

    @JavascriptInterface
    fun getLastIncomingParentCall(): String {
        if (!isTrustedHostActive) return ""
        return AppPrefs.getLastIncomingParentCall(activity.applicationContext)
    }

    @JavascriptInterface
    fun clearLastIncomingParentCall() {
        if (!isTrustedHostActive) return
        AppPrefs.clearLastIncomingParentCall(activity.applicationContext)
    }

    @JavascriptInterface
    fun getCallerIdStatus(): String {
        if (!isTrustedHostActive) {
            return """{"supported":false,"isRoleHeld":false,"hasPhonePerms":false,"hasCallLogPerm":false,"isReady":false,"cachedCount":0,"voiceEnabled":false,"batteryUnrestricted":false,"parentCallerEnabled":true,"parentDueVoiceEnabled":true,"parentScheduleVoiceEnabled":false,"parentCardPopupEnabled":true,"parentOverlayEnabled":true,"outgoingCallEnabled":true,"autoCallLogSyncEnabled":true,"canDrawOverlays":false}"""
        }
        return activity.getCallerIdStatusJson().toString()
    }

    @JavascriptInterface
    fun getMatchedSchoolCallLogs(sinceMs: Long): String {
        if (!isTrustedHostActive) return "[]"
        return activity.queryMatchedSchoolCallLogs(sinceMs).toString()
    }

    @JavascriptInterface
    fun requestOfflineCallerIdPermission() {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.requestOfflineCallerIdPermission()
        }
    }

    @JavascriptInterface
    fun hasOverlayPermission(): Boolean {
        if (!isTrustedHostActive) return false
        return ParentCallOverlayService.canDrawOverlays(activity.applicationContext)
    }

    @JavascriptInterface
    fun requestOverlayPermission() {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.requestOverlayPermission()
        }
    }

    @JavascriptInterface
    fun previewVerifiedSchoolCallOverlay(
        schoolName: String?,
        staffName: String?,
        staffRole: String?,
        phone: String?
    ): Boolean {
        if (!isTrustedHostActive) return false
        return ParentCallerAlertHelper.showTestVerifiedSchoolOverlay(
            context = activity.applicationContext,
            schoolName = schoolName?.trim().orEmpty(),
            staffName = staffName?.trim().orEmpty(),
            staffRole = staffRole?.trim().orEmpty(),
            phone = phone?.trim().orEmpty()
        )
    }

    @JavascriptInterface
    fun syncNativeNstaCallState(jsonStr: String?) {
        if (!isTrustedHostActive) return
        val raw = jsonStr?.trim().orEmpty()
        if (raw.isEmpty()) return
        try {
            val obj = JSONObject(raw)
            val callId = obj.optString("callId", "").trim()
            val phase = obj.optString("phase", "idle").trim().lowercase()
            val isTerminal = phase == "idle" || phase == "ended" || phase == "cancelled" || phase == "missed" || phase == "rejected"
            val ctx = activity.applicationContext

            if (isTerminal) {
                activity.activeNstaCallJson = null
                VoiceAnnouncer.stopSpeaking()
                if (callId.isNotEmpty()) {
                    NotificationHelper.cancelNstaCallNotification(ctx, callId)
                }
                val showOverlayOnEnd = obj.optBoolean("showOverlayOnEnd", false)
                if (phase != "idle" && (!activity.isAppInForeground || showOverlayOnEnd)) {
                    ParentCallOverlayService.showNstaCall(ctx, obj)
                } else {
                    ParentCallOverlayService.hideNstaCall(ctx, callId)
                }
                return
            }

            activity.activeNstaCallJson = obj
            if (phase != "ringing_incoming") {
                VoiceAnnouncer.stopSpeaking()
                if (callId.isNotEmpty()) {
                    NotificationHelper.cancelNstaCallNotification(ctx, callId)
                }
            }

            val forceOverlay = obj.optBoolean("showOverlay", false)
            if (!activity.isAppInForeground || forceOverlay) {
                ParentCallOverlayService.showNstaCall(ctx, obj)
            } else {
                ParentCallOverlayService.hideNstaCall(ctx, callId)
            }
        } catch (_: Exception) {}
    }

    @JavascriptInterface
    fun dismissNativeNstaCallAlert(callId: String?) {
        if (!isTrustedHostActive) return
        val cleanId = callId?.trim().orEmpty()
        val ctx = activity.applicationContext
        activity.activeNstaCallJson = null
        VoiceAnnouncer.stopSpeaking()
        if (cleanId.isNotEmpty()) {
            NotificationHelper.cancelNstaCallNotification(ctx, cleanId)
        }
        ParentCallOverlayService.hideNstaCall(ctx, cleanId)
    }

    @JavascriptInterface
    fun getAppVersionInfo(): String {
        if (!isTrustedHostActive) {
            return """{"supported":false,"versionCode":0,"versionName":""}"""
        }
        return try {
            JSONObject().apply {
                put("supported", true)
                put("versionCode", BuildConfig.VERSION_CODE)
                put("versionName", BuildConfig.VERSION_NAME)
            }.toString()
        } catch (_: Exception) {
            """{"supported":false,"versionCode":0,"versionName":""}"""
        }
    }

    @JavascriptInterface
    fun getMissedSchoolCalls(): String {
        if (!isTrustedHostActive) return "[]"
        return AppPrefs.getMissedSchoolCallsJson(activity.applicationContext)
    }

    @JavascriptInterface
    fun dismissMissedSchoolCall(phone: String?, callDateMs: Long) {
        if (!isTrustedHostActive) return
        AppPrefs.dismissMissedSchoolCall(activity.applicationContext, phone, callDateMs)
    }

    @JavascriptInterface
    fun clearAllMissedSchoolCalls() {
        if (!isTrustedHostActive) return
        AppPrefs.clearAllMissedSchoolCalls(activity.applicationContext)
    }

    @JavascriptInterface
    fun setWalkieOptions(jsonStr: String?) {
        if (!isTrustedHostActive) return
        val clean = jsonStr?.trim().orEmpty()
        if (clean.isEmpty()) return
        AppPrefs.saveWalkieOptions(activity.applicationContext, clean)
    }

    @JavascriptInterface
    fun getWalkieStatus(): String {
        if (!isTrustedHostActive) return "{}"
        return try {
            JSONObject().apply {
                put("enabled", AppPrefs.isWalkieEnabled(activity.applicationContext))
                put("autoPlay", AppPrefs.isWalkieAutoPlayEnabled(activity.applicationContext))
                put("startTime", AppPrefs.getWalkieStartTime(activity.applicationContext))
                put("endTime", AppPrefs.getWalkieEndTime(activity.applicationContext))
                put("withinSchoolHours", AppPrefs.isWithinWalkieSchoolHoursNow(activity.applicationContext))
            }.toString()
        } catch (_: Exception) {
            "{}"
        }
    }

    @JavascriptInterface
    fun playNativeWalkieAudio(
        audioBase64: String?,
        mimeType: String?,
        fallbackText: String?,
        dedupeKey: String?
    ) {
        if (!isTrustedHostActive) return
        VoiceAnnouncer.playWalkieMessage(
            context = activity.applicationContext,
            audioBase64 = audioBase64,
            mimeType = mimeType,
            fallbackText = fallbackText,
            dedupeKey = dedupeKey
        )
    }

    @JavascriptInterface
    fun triggerHaptic(kind: String?) {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.performNativeHaptic(kind ?: "light")
        }
    }

    @JavascriptInterface
    fun shareText(title: String?, text: String?, url: String?) {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.shareNativeContent(title.orEmpty(), text.orEmpty(), url.orEmpty())
        }
    }

    @JavascriptInterface
    fun isIgnoringBatteryOptimizations(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.isIgnoringBatteryOptimizations()
    }

    @JavascriptInterface
    fun openBatteryOptimizationSettings() {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.requestBatteryOptimizationExemption()
        }
    }

    @JavascriptInterface
    fun authenticateBiometric(promptTitle: String?, jsCallbackName: String?) {
        if (!isTrustedHostActive) return
        val safeCb = (jsCallbackName ?: "__onLifeMakerBiometricResult")
            .replace(Regex("[^a-zA-Z0-9_]"), "")
            .ifBlank { "__onLifeMakerBiometricResult" }
        activity.runOnUiThread {
            activity.launchBiometricPrompt(
                promptTitle?.takeIf { it.isNotBlank() } ?: "SCHOOL+ Unlock",
                safeCb
            )
        }
    }

    @JavascriptInterface
    fun setFirebaseAuthToken(token: String?) {
        if (!isTrustedHostActive) return
        val clean = token?.trim().orEmpty()
        if (clean.isEmpty()) return
        val prev = AppPrefs.getFirebaseAuthToken(activity.applicationContext)
        if (prev == clean) return
        AppPrefs.setFirebaseAuthToken(activity.applicationContext, clean)
        activity.runOnUiThread {
            if (AppPrefs.isVoiceGuardEnabled(activity.applicationContext)) {
                VoiceGuardService.startOrUpdate(activity.applicationContext)
            }
        }
    }

    @JavascriptInterface
    fun syncIdentity(jsonStr: String) {
        if (!isTrustedHostActive) return
        try {
            val obj = JSONObject(jsonStr)
            val userId = obj.optString("userId", "").trim()
            val schoolId = obj.optString("schoolId", "").trim()
            val authToken = obj.optString("authToken", "").trim()
            if (authToken.isNotEmpty()) {
                AppPrefs.setFirebaseAuthToken(activity.applicationContext, authToken)
            }
            val arr = obj.optJSONArray("studentIds")
            val studentIds = buildList {
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        val s = arr.optString(i, "").trim()
                        if (s.isNotEmpty()) add(s)
                    }
                }
            }
            if (obj.has("parentFeeAmountVoiceEnabled")) {
                AppPrefs.setParentFeeAmountVoiceEnabled(
                    activity.applicationContext,
                    obj.optBoolean("parentFeeAmountVoiceEnabled", false)
                )
            }
            if (obj.has("messengerVoiceEnabled")) {
                AppPrefs.setMessengerVoiceEnabled(
                    activity.applicationContext,
                    obj.optBoolean("messengerVoiceEnabled", true)
                )
            }
            AppPrefs.saveIdentity(activity.applicationContext, userId, schoolId, studentIds)
            if (userId.isNotEmpty() || studentIds.isNotEmpty()) {
                LifeMakerMessagingService.syncStoredTokenIfReady(activity.applicationContext)
            }
            activity.runOnUiThread {
                if (userId.isEmpty() && studentIds.isEmpty() && schoolId.isEmpty()) {
                    VoiceGuardService.stop(activity.applicationContext)
                } else if (AppPrefs.isVoiceGuardEnabled(activity.applicationContext)) {
                    VoiceGuardService.startOrUpdate(activity.applicationContext)
                }
            }
        } catch (_: Exception) {}
    }

    @JavascriptInterface
    fun printCurrentPage() {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.printWebView()
        }
    }

    @JavascriptInterface
    fun printCurrentPageWithOptions(orientation: String?, jobName: String?) {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.printWebView(orientation, jobName)
        }
    }

    @JavascriptInterface
    fun printHtml(htmlContent: String?, orientation: String?, jobName: String?) {
        if (!isTrustedHostActive) return
        val raw = htmlContent ?: ""
        activity.runOnUiThread {
            activity.printHtmlDocument(raw, orientation, jobName)
        }
    }

    @JavascriptInterface
    fun openInChrome(url: String?) {
        if (!isTrustedHostActive) return
        val target = url?.trim().orEmpty()
        if (target.isEmpty()) return
        activity.runOnUiThread {
            activity.openUrlInChromeBrowser(target)
        }
    }

    @JavascriptInterface
    fun hasOfflineCallPermission(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.hasOfflineCallPermission()
    }

    @JavascriptInterface
    fun hasAutoCallLogPermission(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.hasAutoCallLogPermission()
    }

    @JavascriptInterface
    fun requestAutoCallLogPermission() {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.requestAutoCallLogPermission()
        }
    }

    @JavascriptInterface
    fun getLatestCallLogInfo(phone: String?, sinceMs: Long): String {
        if (!isTrustedHostActive) return """{"found":false}"""
        val cleanPhone = phone?.trim().orEmpty()
        if (cleanPhone.isEmpty()) return """{"found":false}"""
        return activity.queryLatestCallLogInfo(cleanPhone, sinceMs).toString()
    }

    @JavascriptInterface
    fun startOfflinePhoneCall(phone: String?, trackingId: String?): Boolean {
        if (!isTrustedHostActive) return false
        val cleanPhone = phone?.trim().orEmpty()
        if (cleanPhone.isEmpty()) return false
        val safeTrackingId = trackingId?.trim().orEmpty().ifBlank {
            "call_${System.currentTimeMillis()}"
        }
        activity.runOnUiThread {
            activity.launchOfflinePhoneCall(cleanPhone, safeTrackingId)
        }
        return true
    }

    @JavascriptInterface
    fun getDeviceAdminStatus(): String {
        if (!isTrustedHostActive) {
            return """{"supported":false,"isAdminActive":false,"isDeviceOwner":false,"isUninstallBlocked":false}"""
        }
        return activity.getDeviceAdminStatusJson().toString()
    }

    @JavascriptInterface
    fun isDeviceAdminActive(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.isDeviceAdminActive()
    }

    @JavascriptInterface
    fun isDeviceOwnerApp(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.isDeviceOwnerApp()
    }

    @JavascriptInterface
    fun requestDeviceAdmin(): Boolean {
        if (!isTrustedHostActive) return false
        activity.runOnUiThread {
            activity.requestDeviceAdminActivation()
        }
        return true
    }

    @JavascriptInterface
    fun deactivateDeviceAdmin(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.deactivateDeviceAdmin()
    }

    @JavascriptInterface
    fun openDeviceAdminSettings() {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.openDeviceAdminSettings()
        }
    }

    @JavascriptInterface
    fun setUninstallBlocked(blocked: Boolean): Boolean {
        if (!isTrustedHostActive) return false
        return activity.setUninstallBlockedByOwner(blocked)
    }

    @JavascriptInterface
    fun lockDeviceScreen(): Boolean {
        if (!isTrustedHostActive) return false
        if (!activity.isDeviceAdminActive()) return false
        activity.runOnUiThread {
            activity.lockDeviceScreenNow()
        }
        return true
    }

    @JavascriptInterface
    fun isAccessibilityGuardEnabled(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.isAccessibilityGuardEnabled()
    }

    @JavascriptInterface
    fun openAccessibilityGuardSettings() {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.openAccessibilityGuardSettings()
        }
    }

    @JavascriptInterface
    fun setAccessibilityGuardLocked(locked: Boolean): Boolean {
        if (!isTrustedHostActive) return false
        return activity.setAccessibilityGuardLocked(locked)
    }

    @JavascriptInterface
    fun setUninstallPinRequired(required: Boolean): Boolean {
        if (!isTrustedHostActive) return false
        return activity.setUninstallPinRequired(required)
    }

    @JavascriptInterface
    fun isUninstallPinRequired(): Boolean {
        if (!isTrustedHostActive) return true
        return activity.isUninstallPinRequired()
    }

    @JavascriptInterface
    fun unlockUninstallProtectionTemporarily(seconds: Int): Boolean {
        if (!isTrustedHostActive) return false
        return activity.unlockUninstallProtectionTemporarily(seconds)
    }

    @JavascriptInterface
    fun syncAdminPinHash(pinHash: String?) {
        if (!isTrustedHostActive) return
        val clean = pinHash?.trim().orEmpty()
        val prev = AppPrefs.getAdminPinHash(activity.applicationContext)
        if (prev == clean) return
        AppPrefs.setAdminPinHash(activity.applicationContext, clean)
        activity.runOnUiThread {
            activity.pushDeviceAdminStatusToWebView()
        }
    }

    @JavascriptInterface
    fun hasNativeAdminPin(): Boolean {
        if (!isTrustedHostActive) return false
        return AppPrefs.hasAdminPinHash(activity.applicationContext)
    }

    @JavascriptInterface
    fun getTamperAttempts(): String {
        if (!isTrustedHostActive) return "[]"
        return AppPrefs.getTamperAttemptsJson(activity.applicationContext)
    }

    @JavascriptInterface
    fun clearTamperAttempts() {
        if (!isTrustedHostActive) return
        AppPrefs.clearTamperAttempts(activity.applicationContext)
    }

    @JavascriptInterface
    fun saveBase64Download(base64Data: String, rawFileName: String?, rawMimeType: String?) {
        if (!isTrustedHostActive) return
        try {
            val pureBase64 = base64Data.substringAfter("base64,", base64Data)
            val bytes = Base64.decode(pureBase64, Base64.DEFAULT)
            val safeFileName = (rawFileName ?: "LifeMaker_Document_${System.currentTimeMillis()}.pdf")
                .replace(Regex("[^a-zA-Z0-9._-]"), "_")
                .ifBlank { "LifeMaker_Document_${System.currentTimeMillis()}.pdf" }
            val mimeType = rawMimeType?.takeIf { it.isNotBlank() } ?: "application/octet-stream"

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeFileName)
                    put(MediaStore.Downloads.MIME_TYPE, mimeType)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val resolver = activity.contentResolver
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                if (uri != null) {
                    resolver.openOutputStream(uri)?.use { it.write(bytes) }
                }
            } else {
                val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                if (!downloadsDir.exists()) downloadsDir.mkdirs()
                val outFile = File(downloadsDir, safeFileName)
                FileOutputStream(outFile).use { it.write(bytes) }
                MediaScannerConnection.scanFile(activity, arrayOf(outFile.absolutePath), arrayOf(mimeType), null)
            }

            activity.runOnUiThread {
                Toast.makeText(activity, "Downloaded: $safeFileName", Toast.LENGTH_SHORT).show()
            }
        } catch (_: Exception) {
            activity.runOnUiThread {
                Toast.makeText(activity, "Download failed", Toast.LENGTH_SHORT).show()
            }
        }
    }

    @JavascriptInterface
    fun hasLocationPermission(): Boolean {
        if (!isTrustedHostActive) return false
        return BusGpsForegroundService.hasLocationPermission(activity.applicationContext)
    }

    @JavascriptInterface
    fun requestLocationPermission() {
        if (!isTrustedHostActive) return
        activity.runOnUiThread {
            activity.requestLocationPermissionIfNeeded()
        }
    }

    @JavascriptInterface
    fun isBusGpsServiceRunning(): Boolean {
        if (!isTrustedHostActive) return false
        return AppPrefs.isBusGpsActive(activity.applicationContext) &&
            BusGpsForegroundService.hasLocationPermission(activity.applicationContext)
    }

    @JavascriptInterface
    fun startNativeBusGps(configJson: String?): Boolean {
        if (!isTrustedHostActive) return false
        val clean = configJson?.trim().orEmpty()
        if (clean.isEmpty()) return false
        AppPrefs.saveBusGpsConfig(activity.applicationContext, clean)
        if (!BusGpsForegroundService.hasLocationPermission(activity.applicationContext)) {
            activity.runOnUiThread {
                activity.requestLocationPermissionIfNeeded()
            }
            return false
        }
        return BusGpsForegroundService.startOrUpdate(activity.applicationContext)
    }

    @JavascriptInterface
    fun updateNativeBusGpsStops(currentStop: String?, completedStopsJson: String?) {
        if (!isTrustedHostActive) return
        AppPrefs.updateBusGpsStops(activity.applicationContext, currentStop, completedStopsJson)
    }

    @JavascriptInterface
    fun updateNativeBusGpsAuthToken(token: String?) {
        if (!isTrustedHostActive) return
        AppPrefs.updateBusGpsAuthToken(activity.applicationContext, token)
    }

    @JavascriptInterface
    fun stopNativeBusGps() {
        if (!isTrustedHostActive) return
        BusGpsForegroundService.stop(activity.applicationContext)
    }

    @JavascriptInterface
    fun syncPendingUpiProofs(jsonStr: String?) {
        if (!isTrustedHostActive) return
        UpiProofOverlayService.syncFromWeb(activity.applicationContext, jsonStr.orEmpty())
    }

    @JavascriptInterface
    fun markUpiProofHandled(proofId: String?) {
        if (!isTrustedHostActive) return
        val clean = proofId?.trim().orEmpty()
        if (clean.isNotEmpty()) {
            UpiProofOverlayService.removeProof(activity.applicationContext, clean)
        }
    }

    @JavascriptInterface
    fun speakNativeVoice(text: String?) {
        if (!isTrustedHostActive) return
        val clean = text?.trim().orEmpty()
        if (clean.isNotEmpty()) {
            VoiceAnnouncer.speakDirect(activity.applicationContext, clean)
        }
    }

    @JavascriptInterface
    fun getInstalledUpiApps(): String {
        if (!isTrustedHostActive) return "[]"
        return activity.getInstalledUpiAppsJson()
    }

    @JavascriptInterface
    fun launchUpiApp(upiUri: String?, packageName: String?): Boolean {
        if (!isTrustedHostActive) return false
        val uri = upiUri?.trim().orEmpty()
        if (uri.isEmpty()) return false
        return activity.launchDedicatedUpiApp(uri, packageName?.trim())
    }

    @JavascriptInterface
    fun syncNativeBootBranding(jsonStr: String?) {
        if (!isTrustedHostActive) return
        BootMediaCacheHelper.syncFromWebPayload(activity.applicationContext, jsonStr)
    }

    @JavascriptInterface
    fun saveNativeBootVideoBase64(slot: String?, base64Data: String?, sourceUrl: String?) {
        if (!isTrustedHostActive) return
        BootMediaCacheHelper.saveBase64BootVideo(
            activity.applicationContext,
            slot,
            base64Data,
            sourceUrl
        )
    }

    @JavascriptInterface
    fun wasNativeBootSplashPlayed(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.wasNativeBootVideoPlayedThisLaunch
    }

    @JavascriptInterface
    fun setExamSecureMode(enabled: Boolean): Boolean {
        if (!isTrustedHostActive) return false
        activity.setExamSecureMode(enabled)
        return true
    }

    @JavascriptInterface
    fun isExamSecureModeEnabled(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.isExamSecureModeEnabled
    }

    @JavascriptInterface
    fun setScreenCaptureBlocked(enabled: Boolean): Boolean {
        if (!isTrustedHostActive) return false
        activity.setScreenCaptureBlocked(enabled)
        return true
    }

    @JavascriptInterface
    fun isScreenCaptureBlocked(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.isScreenCaptureBlockEnabled || activity.isExamSecureModeEnabled
    }

    @JavascriptInterface
    fun startExamScreenPinning(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.startExamScreenPinning()
    }

    @JavascriptInterface
    fun stopExamScreenPinning() {
        if (!isTrustedHostActive) return
        activity.stopExamScreenPinning()
    }

    @JavascriptInterface
    fun isExamScreenPinned(): Boolean {
        if (!isTrustedHostActive) return false
        return activity.isExamScreenPinned()
    }

    @JavascriptInterface
    fun setSimMissedCallBotConfig(jsonStr: String?) {
        if (!isTrustedHostActive) return
        val clean = jsonStr?.trim().orEmpty()
        if (clean.isEmpty()) return
        AppPrefs.saveSimMissedCallBotConfig(activity.applicationContext, clean)
        SimMissedCallBotDispatcher.flushPendingQueue(activity.applicationContext)
    }

    @JavascriptInterface
    fun getSimMissedCallBotStatus(): String {
        if (!isTrustedHostActive) {
            return """{"supported":false,"enabled":false,"botServerUrl":"","slotId":1,"includeUnknownCallers":true}"""
        }
        return AppPrefs.getSimMissedCallBotStatusJson(activity.applicationContext)
    }
}
