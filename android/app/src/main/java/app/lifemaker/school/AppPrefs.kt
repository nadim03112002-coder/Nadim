package app.lifemaker.school

import android.content.Context
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.util.UUID

data class CallerDirectoryMatch(
    val schoolName: String,
    val name: String,
    val role: String,
    val last10: String,
    val kind: String = "STAFF",
    val studentSummary: String = "",
    val relationLabel: String = "",
    val fatherName: String = "",
    val primaryStudentId: String = "",
    val dueAmount: Long = 0L,
    val unpaidMonthsCount: Int = 0,
    val promiseDate: String = "",
    val promisedAmount: Long = 0L,
    val nextCallDate: String = "",
    val solvedToday: Boolean = false,
    val settled: Boolean = false,
    val lastNote: String = "",
    val absentToday: Boolean = false,
    val enquiryId: String = "",
    val enquiryStage: String = "",
    val enquiryFollowUpDate: String = "",
    val enquiryVisitDate: String = "",
    val enquiryNote: String = "",
    val counsellorName: String = ""
) {
    fun toJson(
        receivedAtMs: Long = System.currentTimeMillis(),
        postCall: Boolean = false,
        direction: String = "INCOMING",
        durationSec: Int = 0,
        callType: String = ""
    ): JSONObject = JSONObject().apply {
        put("phone", last10)
        put("name", name)
        put("role", role)
        put("schoolName", schoolName)
        put("kind", kind)
        put("studentSummary", studentSummary)
        put("relationLabel", relationLabel)
        put("fatherName", fatherName)
        put("primaryStudentId", primaryStudentId)
        put("dueAmount", dueAmount)
        put("unpaidMonthsCount", unpaidMonthsCount)
        put("promiseDate", promiseDate)
        put("promisedAmount", promisedAmount)
        put("nextCallDate", nextCallDate)
        put("solvedToday", solvedToday)
        put("settled", settled)
        put("lastNote", lastNote)
        put("absentToday", absentToday)
        put("enquiryId", enquiryId)
        put("enquiryStage", enquiryStage)
        put("enquiryFollowUpDate", enquiryFollowUpDate)
        put("enquiryVisitDate", enquiryVisitDate)
        put("enquiryNote", enquiryNote)
        put("counsellorName", counsellorName)
        put("postCall", postCall)
        put("direction", direction.ifBlank { "INCOMING" })
        put("durationSec", durationSec.coerceAtLeast(0))
        put("callType", callType.ifBlank { direction.ifBlank { "INCOMING" } })
        put("receivedAtMs", receivedAtMs)
    }
}

object AppPrefs {
    private const val PREF_NAME = "life_maker_prefs"
    private const val KEY_USER_ID = "user_id"
    private const val KEY_SCHOOL_ID = "school_id"
    private const val KEY_STUDENT_IDS = "student_ids_json"
    private const val KEY_FCM_TOKEN = "fcm_token"
    private const val KEY_DEVICE_ID = "device_id"
    private const val KEY_VOICE_GUARD_ENABLED = "voice_guard_enabled"
    private const val KEY_MESSENGER_VOICE_ENABLED = "messenger_voice_enabled_v1"
    private const val KEY_CALLER_VOICE_ANNOUNCE_ENABLED = "caller_voice_announce_enabled"
    private const val KEY_PARENT_CALLER_ID_ENABLED = "parent_caller_id_enabled"
    private const val KEY_PARENT_DUE_VOICE_ENABLED = "parent_due_voice_enabled"
    private const val KEY_PARENT_SCHEDULE_VOICE_ENABLED = "parent_schedule_voice_enabled"
    private const val KEY_PARENT_CARD_POPUP_ENABLED = "parent_card_popup_enabled"
    private const val KEY_PARENT_OVERLAY_ENABLED = "parent_overlay_enabled_v1"
    private const val KEY_OUTGOING_CALL_ID_ENABLED = "outgoing_parent_call_id_enabled_v1"
    private const val KEY_AUTO_CALL_LOG_SYNC_ENABLED = "auto_sim_call_log_sync_v1"
    private const val KEY_PARENT_FEE_AMOUNT_VOICE_ENABLED = "parent_fee_amount_voice_enabled_v1"
    private const val KEY_LAST_INCOMING_PARENT_CALL = "last_incoming_parent_call_v1"
    private const val KEY_ACTIVE_RINGING_CALLER_JSON = "active_ringing_caller_v1"
    private const val KEY_ACTIVE_RINGING_CALL_DIRECTION = "active_ringing_call_direction_v1"
    private const val KEY_ACTIVE_RINGING_CALLER_AT_MS = "active_ringing_caller_at_ms"
    private const val KEY_ACTIVE_CALL_WAS_ANSWERED = "active_call_was_answered_v1"
    private const val KEY_RECENT_MATCHED_SIM_CALLS = "recent_matched_sim_calls_v1"
    private const val KEY_MISSED_SCHOOL_CALLS = "missed_school_calls_v1"
    private const val KEY_CALLER_DIR_JSON = "school_caller_directory_v1"
    private const val KEY_CALLER_DIR_SCHOOL = "school_caller_directory_school"
    private const val KEY_SEEN_IDS = "seen_notif_ids_json"
    private const val KEY_DEVICE_ADMIN_ENABLED_AT = "device_admin_enabled_at"
    private const val KEY_ACCESSIBILITY_GUARD_LOCKED = "accessibility_guard_locked"
    private const val KEY_UNINSTALL_PIN_REQUIRED = "uninstall_pin_required_v1"
    private const val KEY_GUARD_UNLOCK_UNTIL_MS = "guard_unlock_until_ms"
    private const val KEY_ADMIN_PIN_HASH = "admin_pin_hash_v1"
    private const val KEY_WALKIE_ENABLED = "walkie_enabled_v1"
    private const val KEY_WALKIE_AUTO_PLAY = "walkie_auto_play_v1"
    private const val KEY_WALKIE_START_TIME = "walkie_start_time_v1"
    private const val KEY_WALKIE_END_TIME = "walkie_end_time_v1"
    private const val KEY_WALKIE_DAYS_JSON = "walkie_days_json_v1"
    private const val KEY_BUS_GPS_ACTIVE = "bus_gps_active_v1"
    private const val KEY_BUS_GPS_CONFIG_JSON = "bus_gps_config_json_v1"
    private const val KEY_BUS_GPS_AUTH_TOKEN = "bus_gps_auth_token_v1"
    private const val KEY_FIREBASE_AUTH_TOKEN = "firebase_auth_token_v1"
    private const val KEY_PENDING_UPI_PROOFS = "pending_upi_proofs_v1"
    private const val KEY_BOOT_VIDEO_ENABLED = "native_boot_video_enabled_v1"
    private const val KEY_BOOT_VIDEO_FIRST_URL = "native_boot_video_first_url_v1"
    private const val KEY_BOOT_VIDEO_REPEAT_URL = "native_boot_video_repeat_url_v1"
    private const val KEY_BOOT_VIDEO_SEEN_FIRST = "native_boot_video_seen_first_v1"
    private const val KEY_CACHED_SCHOOL_ID = "native_cached_school_id_v1"
    private const val KEY_CACHED_SCHOOL_NAME = "native_cached_school_name_v1"
    private const val KEY_CACHED_SCHOOL_LOGO_URL = "native_cached_school_logo_url_v1"
    private const val KEY_CACHED_SCHOOL_DEV_NAME = "native_cached_school_dev_name_v1"
    private const val KEY_TAMPER_ATTEMPTS_JSON = "uninstall_tamper_attempts_v1"
    private const val KEY_SIM_MISSED_BOT_ENABLED = "sim_missed_bot_enabled_v1"
    private const val KEY_SIM_MISSED_BOT_URL = "sim_missed_bot_url_v1"
    private const val KEY_SIM_MISSED_BOT_PIN = "sim_missed_bot_pin_v1"
    private const val KEY_SIM_MISSED_BOT_SLOT_ID = "sim_missed_bot_slot_id_v1"
    private const val KEY_SIM_MISSED_BOT_INCLUDE_UNKNOWN = "sim_missed_bot_include_unknown_v1"
    private const val KEY_SIM_MISSED_BOT_COOLDOWNS = "sim_missed_bot_cooldowns_v1"
    private const val KEY_SIM_MISSED_BOT_LAST_LOG = "sim_missed_bot_last_log_v1"
    private const val KEY_SIM_MISSED_BOT_OFFLINE_QUEUE = "sim_missed_bot_offline_queue_v1"
    private const val KEY_UNKNOWN_RINGING_PHONE = "unknown_ringing_phone_v1"
    private const val KEY_UNKNOWN_RINGING_AT_MS = "unknown_ringing_at_ms_v1"
    private const val KEY_UNKNOWN_RINGING_ANSWERED = "unknown_ringing_answered_v1"

    private val SAFE_KEY_REGEX = Regex("[.#$\\[\\]/\\s]")

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)

    fun sanitizeRtdbKey(raw: String): String =
        raw.trim().replace(SAFE_KEY_REGEX, "_")

    fun getPersistentHardwareDeviceId(context: Context): String {
        val androidId = try {
            Settings.Secure.getString(
                context.applicationContext.contentResolver,
                Settings.Secure.ANDROID_ID
            )?.trim().orEmpty()
        } catch (_: Exception) {
            ""
        }
        if (androidId.isNotEmpty() && androidId != "9774d56d682e549c") {
            return try {
                val digest = MessageDigest.getInstance("SHA-256")
                    .digest("schoolplus_hw_v1:$androidId".toByteArray(Charsets.UTF_8))
                val hex = digest.joinToString("") { "%02x".format(it) }.take(32)
                "and_$hex"
            } catch (_: Exception) {
                "and_${sanitizeRtdbKey(androidId)}"
            }
        }
        return getOrCreateDeviceId(context)
    }

    fun getOrCreateDeviceId(context: Context): String {
        val p = prefs(context)
        val existing = p.getString(KEY_DEVICE_ID, null)
        if (!existing.isNullOrBlank()) return existing
        val created = "lm_android_" + UUID.randomUUID().toString().replace("-", "").take(16)
        p.edit().putString(KEY_DEVICE_ID, created).apply()
        return created
    }

    fun saveIdentity(context: Context, userId: String, schoolId: String, studentIds: List<String>) {
        val arr = JSONArray()
        studentIds.map { it.trim() }.filter { it.isNotEmpty() }.distinct().forEach { arr.put(it) }
        prefs(context).edit()
            .putString(KEY_USER_ID, userId.trim())
            .putString(KEY_SCHOOL_ID, schoolId.trim())
            .putString(KEY_STUDENT_IDS, arr.toString())
            .apply()
    }

    fun getUserId(context: Context): String =
        prefs(context).getString(KEY_USER_ID, "")?.trim() ?: ""

    fun getSchoolId(context: Context): String =
        prefs(context).getString(KEY_SCHOOL_ID, "")?.trim() ?: ""

    fun getStudentIds(context: Context): List<String> {
        val raw = prefs(context).getString(KEY_STUDENT_IDS, "[]") ?: "[]"
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val v = arr.optString(i).trim()
                    if (v.isNotEmpty()) add(v)
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun getInboxKeys(context: Context): List<String> {
        val keys = linkedSetOf<String>()
        val uid = getUserId(context)
        if (uid.isNotEmpty()) keys.add(sanitizeRtdbKey(uid))
        getStudentIds(context).forEach { sid ->
            val clean = sanitizeRtdbKey(sid)
            if (clean.isNotEmpty()) keys.add(clean)
        }
        return keys.toList()
    }

    fun setFcmToken(context: Context, token: String) {
        prefs(context).edit().putString(KEY_FCM_TOKEN, token.trim()).apply()
    }

    fun getFcmToken(context: Context): String =
        prefs(context).getString(KEY_FCM_TOKEN, "")?.trim() ?: ""

    fun setFirebaseAuthToken(context: Context, token: String?) {
        val clean = token?.trim().orEmpty()
        prefs(context).edit().putString(KEY_FIREBASE_AUTH_TOKEN, clean).apply()
    }

    fun getFirebaseAuthToken(context: Context): String =
        prefs(context).getString(KEY_FIREBASE_AUTH_TOKEN, "")?.trim() ?: ""

    fun isVoiceGuardEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_VOICE_GUARD_ENABLED, true)

    fun setVoiceGuardEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_VOICE_GUARD_ENABLED, enabled).apply()
    }

    fun isMessengerVoiceEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_MESSENGER_VOICE_ENABLED, true)

    fun setMessengerVoiceEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_MESSENGER_VOICE_ENABLED, enabled).apply()
    }

    fun getDeviceAdminEnabledAt(context: Context): Long =
        prefs(context).getLong(KEY_DEVICE_ADMIN_ENABLED_AT, 0L)

    fun setDeviceAdminEnabledAt(context: Context, timestampMs: Long) {
        prefs(context).edit().putLong(KEY_DEVICE_ADMIN_ENABLED_AT, timestampMs).apply()
    }

    fun isAccessibilityGuardLocked(context: Context): Boolean =
        prefs(context).getBoolean(KEY_ACCESSIBILITY_GUARD_LOCKED, true)

    fun setAccessibilityGuardLocked(context: Context, locked: Boolean) {
        prefs(context).edit().putBoolean(KEY_ACCESSIBILITY_GUARD_LOCKED, locked).apply()
    }

    fun isUninstallPinRequired(context: Context): Boolean =
        prefs(context).getBoolean(KEY_UNINSTALL_PIN_REQUIRED, true)

    fun setUninstallPinRequired(context: Context, required: Boolean) {
        prefs(context).edit().putBoolean(KEY_UNINSTALL_PIN_REQUIRED, required).apply()
    }

    fun getGuardUnlockUntilMs(context: Context): Long =
        prefs(context).getLong(KEY_GUARD_UNLOCK_UNTIL_MS, 0L)

    fun setGuardUnlockUntilMs(context: Context, untilMs: Long) {
        prefs(context).edit().putLong(KEY_GUARD_UNLOCK_UNTIL_MS, untilMs).apply()
    }

    fun getAdminPinHash(context: Context): String =
        prefs(context).getString(KEY_ADMIN_PIN_HASH, "")?.trim() ?: ""

    fun hasAdminPinHash(context: Context): Boolean =
        getAdminPinHash(context).isNotEmpty()

    fun setAdminPinHash(context: Context, hash: String?) {
        val clean = hash?.trim().orEmpty()
        prefs(context).edit().putString(KEY_ADMIN_PIN_HASH, clean).apply()
    }

    fun computePinHash(rawPin: String): String {
        val clean = rawPin.trim()
        if (clean.isEmpty()) return ""
        return try {
            val digest = MessageDigest.getInstance("SHA-256")
                .digest("lm_admin_guard_v1:$clean".toByteArray(Charsets.UTF_8))
            digest.joinToString("") { "%02x".format(it) }
        } catch (_: Exception) {
            ""
        }
    }

    fun verifyAdminPin(context: Context, rawPin: String): Boolean {
        val stored = getAdminPinHash(context)
        if (stored.isEmpty()) return false
        val candidate = computePinHash(rawPin)
        return candidate.isNotEmpty() && candidate.equals(stored, ignoreCase = true)
    }

    @Synchronized
    fun markNotifSeenIfNew(context: Context, notifId: String): Boolean {
        val clean = notifId.trim()
        if (clean.isEmpty()) return false
        val p = prefs(context)
        val raw = p.getString(KEY_SEEN_IDS, "[]") ?: "[]"
        val list = mutableListOf<String>()
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val item = arr.optString(i)
                if (item.isNotEmpty()) list.add(item)
            }
        } catch (_: Exception) {}

        if (list.contains(clean)) return false

        list.add(clean)
        val trimmed = if (list.size > 200) list.takeLast(200) else list
        val nextArr = JSONArray()
        trimmed.forEach { nextArr.put(it) }
        p.edit().putString(KEY_SEEN_IDS, nextArr.toString()).apply()
        return true
    }

    fun isCallerVoiceAnnounceEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_CALLER_VOICE_ANNOUNCE_ENABLED, true)

    fun setCallerVoiceAnnounceEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_CALLER_VOICE_ANNOUNCE_ENABLED, enabled).apply()
    }

    fun isParentCallerIdEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_PARENT_CALLER_ID_ENABLED, true)

    fun isParentDueVoiceEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_PARENT_DUE_VOICE_ENABLED, true)

    fun isParentScheduleVoiceEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_PARENT_SCHEDULE_VOICE_ENABLED, false)

    fun isParentCardPopupEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_PARENT_CARD_POPUP_ENABLED, true)

    fun isParentOverlayEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_PARENT_OVERLAY_ENABLED, true)

    fun isOutgoingCallIdEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_OUTGOING_CALL_ID_ENABLED, true)

    fun isAutoCallLogSyncEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_AUTO_CALL_LOG_SYNC_ENABLED, true)

    fun isParentFeeAmountVoiceEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_PARENT_FEE_AMOUNT_VOICE_ENABLED, false)

    fun setParentFeeAmountVoiceEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_PARENT_FEE_AMOUNT_VOICE_ENABLED, enabled).apply()
    }

    private fun resolvePrivacyDueDatePhrase(dueDate: String, rawBody: String): String {
        val tarikhRegex = Regex("""(\d{1,2})\s*(?:तारीख|tarikh|tareekh)""", RegexOption.IGNORE_CASE)
        val nthRegex = Regex("""\b(\d{1,2})(?:st|nd|rd|th)\s+of\s+month""", RegexOption.IGNORE_CASE)
        for (src in listOf(dueDate.trim(), rawBody.trim())) {
            if (src.isEmpty()) continue
            val m1 = tarikhRegex.find(src)
            if (m1 != null) {
                val day = m1.groupValues[1].toIntOrNull()
                if (day != null && day in 1..31) return "$day तारीख तक"
            }
            val m2 = nthRegex.find(src)
            if (m2 != null) {
                val day = m2.groupValues[1].toIntOrNull()
                if (day != null && day in 1..31) return "$day तारीख तक"
            }
        }
        return "5 तारीख तक"
    }

    fun formatPrivacySafeFeeNotification(
        context: Context,
        type: String,
        title: String,
        body: String,
        monthLabel: String = "",
        dueDate: String = "",
        slipType: String = "",
        audience: String = "",
        userId: String = ""
    ): Pair<String, String> {
        val upperType = type.trim().uppercase()
        if (upperType != "MONTHLY_FEE" && upperType != "FEE_RECEIPT") {
            return Pair(title, body)
        }
        if (audience.trim().equals("STAFF", ignoreCase = true) ||
            userId.trim().equals("STAFF_ADMIN", ignoreCase = true)
        ) {
            return Pair(title, body)
        }
        if (isParentFeeAmountVoiceEnabled(context)) {
            return Pair(title, body)
        }
        val combinedLower = "$title $body".lowercase()
        if (combinedLower.contains("अस्वीकृत") ||
            combinedLower.contains("अस्वीकार") ||
            combinedLower.contains("reject")
        ) {
            return Pair(
                "⚠️ स्कूल फीस पेमेंट अपडेट",
                "आपकी फीस पेमेंट से जुड़ा ज़रूरी अपडेट आया है। कृपया ऐप खोलकर विवरण देखें।"
            )
        }
        val monthClean = monthLabel.trim()
        val upperSlip = slipType.trim().uppercase()
        val isReceipt =
            upperSlip == "FEE_RECEIPT" ||
                (upperType == "FEE_RECEIPT" && upperSlip != "A6_DEMAND_SLIP" && upperSlip != "FEE_REMINDER")
        if (isReceipt) {
            val monthPart = if (monthClean.isNotEmpty()) "$monthClean की " else ""
            return Pair(
                "✅ स्कूल फीस रसीद",
                "${monthPart}फीस रसीद आ गई है। पूरा विवरण ऐप में देखें।"
            )
        }
        val duePhrase = resolvePrivacyDueDatePhrase(dueDate, body)
        val monthPart = if (monthClean.isNotEmpty()) "$monthClean का " else ""
        return Pair(
            "📄 स्कूल फीस सूचना",
            "${monthPart}फीस स्लिप आ गया है, कृपया $duePhrase पैसा जमा करें। पूरी राशि ऐप में देखें।"
        )
    }

    fun saveParentCallerIdOptions(context: Context, jsonStr: String) {
        try {
            val obj = JSONObject(jsonStr)
            val editor = prefs(context).edit()
            if (obj.has("parentCallerEnabled")) {
                editor.putBoolean(KEY_PARENT_CALLER_ID_ENABLED, obj.optBoolean("parentCallerEnabled", true))
            }
            if (obj.has("dueVoiceEnabled")) {
                editor.putBoolean(KEY_PARENT_DUE_VOICE_ENABLED, obj.optBoolean("dueVoiceEnabled", true))
            }
            if (obj.has("scheduleVoiceEnabled")) {
                editor.putBoolean(KEY_PARENT_SCHEDULE_VOICE_ENABLED, obj.optBoolean("scheduleVoiceEnabled", false))
            }
            if (obj.has("cardPopupEnabled")) {
                editor.putBoolean(KEY_PARENT_CARD_POPUP_ENABLED, obj.optBoolean("cardPopupEnabled", true))
            }
            if (obj.has("overlayEnabled")) {
                editor.putBoolean(KEY_PARENT_OVERLAY_ENABLED, obj.optBoolean("overlayEnabled", true))
            }
            if (obj.has("outgoingCallEnabled")) {
                editor.putBoolean(KEY_OUTGOING_CALL_ID_ENABLED, obj.optBoolean("outgoingCallEnabled", true))
            }
            if (obj.has("autoCallLogSyncEnabled")) {
                editor.putBoolean(KEY_AUTO_CALL_LOG_SYNC_ENABLED, obj.optBoolean("autoCallLogSyncEnabled", true))
            }
            editor.apply()
        } catch (_: Exception) {}
    }

    fun isWalkieEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_WALKIE_ENABLED, true)

    fun isWalkieAutoPlayEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_WALKIE_AUTO_PLAY, true)

    fun getWalkieStartTime(context: Context): String =
        prefs(context).getString(KEY_WALKIE_START_TIME, "07:30")?.takeIf { it.isNotBlank() } ?: "07:30"

    fun getWalkieEndTime(context: Context): String =
        prefs(context).getString(KEY_WALKIE_END_TIME, "15:30")?.takeIf { it.isNotBlank() } ?: "15:30"

    fun getWalkieDaysJson(context: Context): String =
        prefs(context).getString(KEY_WALKIE_DAYS_JSON, "[1,2,3,4,5,6]")?.takeIf { it.isNotBlank() } ?: "[1,2,3,4,5,6]"

    fun saveWalkieOptions(context: Context, jsonStr: String) {
        try {
            val obj = JSONObject(jsonStr)
            val editor = prefs(context).edit()
            if (obj.has("enabled")) {
                editor.putBoolean(KEY_WALKIE_ENABLED, obj.optBoolean("enabled", true))
            }
            if (obj.has("autoPlay")) {
                editor.putBoolean(KEY_WALKIE_AUTO_PLAY, obj.optBoolean("autoPlay", true))
            }
            val startTime = obj.optString("startTime", "").trim()
            if (Regex("^\\d{2}:\\d{2}$").matches(startTime)) {
                editor.putString(KEY_WALKIE_START_TIME, startTime)
            }
            val endTime = obj.optString("endTime", "").trim()
            if (Regex("^\\d{2}:\\d{2}$").matches(endTime)) {
                editor.putString(KEY_WALKIE_END_TIME, endTime)
            }
            val daysArr = obj.optJSONArray("activeDays")
            if (daysArr != null) {
                editor.putString(KEY_WALKIE_DAYS_JSON, daysArr.toString())
            }
            editor.apply()
        } catch (_: Exception) {}
    }

    fun isWithinWalkieSchoolHoursNow(context: Context): Boolean {
        if (!isWalkieEnabled(context)) return false
        return try {
            val cal = java.util.Calendar.getInstance()
            val jsDay = cal.get(java.util.Calendar.DAY_OF_WEEK) - 1 // Sunday=0..Saturday=6
            val daysArr = JSONArray(getWalkieDaysJson(context))
            var dayAllowed = false
            for (i in 0 until daysArr.length()) {
                if (daysArr.optInt(i, -1) == jsDay) {
                    dayAllowed = true
                    break
                }
            }
            if (!dayAllowed) return false

            val startParts = getWalkieStartTime(context).split(":")
            val endParts = getWalkieEndTime(context).split(":")
            if (startParts.size != 2 || endParts.size != 2) return true
            val startMin = startParts[0].toInt() * 60 + startParts[1].toInt()
            val endMin = endParts[0].toInt() * 60 + endParts[1].toInt()
            val nowMin = cal.get(java.util.Calendar.HOUR_OF_DAY) * 60 + cal.get(java.util.Calendar.MINUTE)
            if (endMin >= startMin) {
                nowMin in startMin..endMin
            } else {
                nowMin >= startMin || nowMin <= endMin
            }
        } catch (_: Exception) {
            true
        }
    }

    fun saveLastIncomingParentCall(
        context: Context,
        match: CallerDirectoryMatch,
        postCall: Boolean = false,
        direction: String = "INCOMING",
        durationSec: Int = 0,
        callType: String = ""
    ) {
        try {
            prefs(context).edit()
                .putString(
                    KEY_LAST_INCOMING_PARENT_CALL,
                    match.toJson(
                        postCall = postCall,
                        direction = direction,
                        durationSec = durationSec,
                        callType = callType
                    ).toString()
                )
                .apply()
        } catch (_: Exception) {}
    }

    fun getLastIncomingParentCall(context: Context): String =
        prefs(context).getString(KEY_LAST_INCOMING_PARENT_CALL, "")?.trim().orEmpty()

    fun clearLastIncomingParentCall(context: Context) {
        prefs(context).edit().remove(KEY_LAST_INCOMING_PARENT_CALL).apply()
    }

    fun setActiveRingingCaller(
        context: Context,
        match: CallerDirectoryMatch,
        direction: String = "INCOMING"
    ) {
        try {
            prefs(context).edit()
                .putString(KEY_ACTIVE_RINGING_CALLER_JSON, match.toJson(direction = direction).toString())
                .putString(KEY_ACTIVE_RINGING_CALL_DIRECTION, direction.ifBlank { "INCOMING" })
                .putLong(KEY_ACTIVE_RINGING_CALLER_AT_MS, System.currentTimeMillis())
                .putBoolean(KEY_ACTIVE_CALL_WAS_ANSWERED, direction.equals("OUTGOING", ignoreCase = true))
                .apply()
        } catch (_: Exception) {}
    }

    fun setActiveCallWasAnswered(context: Context, answered: Boolean) {
        prefs(context).edit().putBoolean(KEY_ACTIVE_CALL_WAS_ANSWERED, answered).apply()
    }

    fun wasActiveCallAnswered(context: Context): Boolean =
        prefs(context).getBoolean(KEY_ACTIVE_CALL_WAS_ANSWERED, false)

    fun getActiveRingingCallDirection(context: Context): String =
        prefs(context).getString(KEY_ACTIVE_RINGING_CALL_DIRECTION, "INCOMING")?.ifBlank { "INCOMING" } ?: "INCOMING"

    fun getActiveRingingCallStartedAtMs(context: Context): Long =
        prefs(context).getLong(KEY_ACTIVE_RINGING_CALLER_AT_MS, 0L)

    fun getActiveRingingCaller(context: Context, maxAgeMs: Long = 20 * 60 * 1000L): CallerDirectoryMatch? {
        return try {
            val p = prefs(context)
            val atMs = p.getLong(KEY_ACTIVE_RINGING_CALLER_AT_MS, 0L)
            if (atMs <= 0L || System.currentTimeMillis() - atMs > maxAgeMs) {
                return null
            }
            val raw = p.getString(KEY_ACTIVE_RINGING_CALLER_JSON, "")?.trim().orEmpty()
            if (raw.isEmpty()) return null
            val obj = JSONObject(raw)
            val last10 = obj.optString("phone", "").trim()
            val name = obj.optString("name", "").trim()
            if (last10.isEmpty() || name.isEmpty()) return null
            CallerDirectoryMatch(
                schoolName = obj.optString("schoolName", "School").ifBlank { "School" },
                name = name,
                role = obj.optString("role", ""),
                last10 = last10,
                kind = obj.optString("kind", "PARENT").ifBlank { "PARENT" },
                studentSummary = obj.optString("studentSummary", ""),
                relationLabel = obj.optString("relationLabel", ""),
                fatherName = obj.optString("fatherName", ""),
                primaryStudentId = obj.optString("primaryStudentId", ""),
                dueAmount = obj.optLong("dueAmount", 0L),
                unpaidMonthsCount = obj.optInt("unpaidMonthsCount", 0),
                promiseDate = obj.optString("promiseDate", ""),
                promisedAmount = obj.optLong("promisedAmount", 0L),
                nextCallDate = obj.optString("nextCallDate", ""),
                solvedToday = obj.optBoolean("solvedToday", false),
                settled = obj.optBoolean("settled", false),
                lastNote = obj.optString("lastNote", ""),
                absentToday = obj.optBoolean("absentToday", false),
                enquiryId = obj.optString("enquiryId", ""),
                enquiryStage = obj.optString("enquiryStage", ""),
                enquiryFollowUpDate = obj.optString("enquiryFollowUpDate", ""),
                enquiryVisitDate = obj.optString("enquiryVisitDate", ""),
                enquiryNote = obj.optString("enquiryNote", ""),
                counsellorName = obj.optString("counsellorName", "")
            )
        } catch (_: Exception) {
            null
        }
    }

    fun clearActiveRingingCaller(context: Context) {
        prefs(context).edit()
            .remove(KEY_ACTIVE_RINGING_CALLER_JSON)
            .remove(KEY_ACTIVE_RINGING_CALL_DIRECTION)
            .remove(KEY_ACTIVE_RINGING_CALLER_AT_MS)
            .remove(KEY_ACTIVE_CALL_WAS_ANSWERED)
            .apply()
    }

    @Synchronized
    fun appendMissedSchoolCall(
        context: Context,
        match: CallerDirectoryMatch,
        callDateMs: Long = System.currentTimeMillis()
    ) {
        try {
            val p = prefs(context)
            val raw = p.getString(KEY_MISSED_SCHOOL_CALLS, "[]") ?: "[]"
            val arr = try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
            val next = JSONArray()
            val entry = JSONObject().apply {
                put("phone", match.last10)
                put("name", match.name)
                put("role", match.role.ifBlank { "School Staff" })
                put("schoolName", match.schoolName)
                put("callDateMs", callDateMs)
            }
            next.put(entry)
            var added = 1
            for (i in 0 until arr.length()) {
                if (added >= 20) break
                val item = arr.optJSONObject(i) ?: continue
                val existingPhone = item.optString("phone", "")
                val existingTime = item.optLong("callDateMs", 0L)
                if (existingPhone == match.last10 && kotlin.math.abs(existingTime - callDateMs) < 15_000L) {
                    continue
                }
                next.put(item)
                added++
            }
            p.edit().putString(KEY_MISSED_SCHOOL_CALLS, next.toString()).apply()
        } catch (_: Exception) {}
    }

    fun getMissedSchoolCallsJson(context: Context): String =
        prefs(context).getString(KEY_MISSED_SCHOOL_CALLS, "[]") ?: "[]"

    @Synchronized
    fun dismissMissedSchoolCall(context: Context, phone: String?, callDateMs: Long) {
        try {
            val cleanPhone = normalizePhoneMatchKey(phone)
            val p = prefs(context)
            val raw = p.getString(KEY_MISSED_SCHOOL_CALLS, "[]") ?: "[]"
            val arr = JSONArray(raw)
            val next = JSONArray()
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val itemPhone = item.optString("phone", "")
                val itemDate = item.optLong("callDateMs", 0L)
                if (itemDate == callDateMs && (cleanPhone.isEmpty() || itemPhone == cleanPhone)) {
                    continue
                }
                next.put(item)
            }
            p.edit().putString(KEY_MISSED_SCHOOL_CALLS, next.toString()).apply()
        } catch (_: Exception) {}
    }

    fun clearAllMissedSchoolCalls(context: Context) {
        prefs(context).edit().putString(KEY_MISSED_SCHOOL_CALLS, "[]").apply()
    }

    @Synchronized
    fun appendRecentMatchedSimCall(
        context: Context,
        match: CallerDirectoryMatch,
        direction: String,
        callType: String,
        durationSec: Int,
        callDateMs: Long
    ) {
        try {
            val p = prefs(context)
            val raw = p.getString(KEY_RECENT_MATCHED_SIM_CALLS, "[]") ?: "[]"
            val arr = try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
            val next = JSONArray()
            val entry = JSONObject().apply {
                put("phone", match.last10)
                put("direction", direction.ifBlank { "INCOMING" })
                put("callType", callType.ifBlank { direction.ifBlank { "INCOMING" } })
                put("durationSec", durationSec.coerceAtLeast(0))
                put("callDateMs", callDateMs)
                put("kind", match.kind)
                put("name", match.name)
                put("studentSummary", match.studentSummary)
                put("relationLabel", match.relationLabel)
                put("fatherName", match.fatherName)
                put("primaryStudentId", match.primaryStudentId)
                put("dueAmount", match.dueAmount)
                put("absentToday", match.absentToday)
                put("enquiryId", match.enquiryId)
                put("schoolName", match.schoolName)
            }
            next.put(entry)
            var added = 1
            for (i in 0 until arr.length()) {
                if (added >= 60) break
                val item = arr.optJSONObject(i) ?: continue
                val existingPhone = item.optString("phone", "")
                val existingTime = item.optLong("callDateMs", 0L)
                if (existingPhone == match.last10 && kotlin.math.abs(existingTime - callDateMs) < 12_000L) {
                    continue
                }
                next.put(item)
                added++
            }
            p.edit().putString(KEY_RECENT_MATCHED_SIM_CALLS, next.toString()).apply()
        } catch (_: Exception) {}
    }

    fun getRecentMatchedSimCalls(context: Context, sinceMs: Long = 0L): JSONArray {
        val out = JSONArray()
        return try {
            val raw = prefs(context).getString(KEY_RECENT_MATCHED_SIM_CALLS, "[]") ?: "[]"
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                if (sinceMs <= 0L || item.optLong("callDateMs", 0L) >= sinceMs) {
                    out.put(item)
                }
            }
            out
        } catch (_: Exception) {
            out
        }
    }

    fun formatIndianRupees(amount: Long): String {
        val clean = amount.coerceAtLeast(0L).toString()
        if (clean.length <= 3) return clean
        val last3 = clean.takeLast(3)
        val rest = clean.dropLast(3)
        val sb = StringBuilder()
        var i = rest.length
        while (i > 0) {
            val start = (i - 2).coerceAtLeast(0)
            if (sb.isNotEmpty()) sb.insert(0, ",")
            sb.insert(0, rest.substring(start, i))
            i = start
        }
        return "$sb,$last3"
    }

    fun formatShortDateLabel(rawYmd: String): String {
        val clean = rawYmd.trim()
        if (clean.isEmpty()) return ""
        return try {
            val inFmt = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
            val todayStr = inFmt.format(java.util.Date())
            if (clean == todayStr) return "Aaj"
            val parsed = inFmt.parse(clean) ?: return clean
            java.text.SimpleDateFormat("d MMM", java.util.Locale.ENGLISH).format(parsed)
        } catch (_: Exception) {
            clean
        }
    }

    fun formatSpokenHindiDateLabel(rawYmd: String): String {
        val clean = rawYmd.trim()
        if (clean.isEmpty()) return ""
        return try {
            val inFmt = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
            val todayStr = inFmt.format(java.util.Date())
            if (clean == todayStr) return "आज"
            val parts = clean.split("-")
            if (parts.size == 3) {
                val monthIdx = (parts[1].toIntOrNull() ?: 0) - 1
                val dayNum = parts[2].toIntOrNull()
                val months = arrayOf(
                    "जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून",
                    "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"
                )
                if (dayNum != null && monthIdx in months.indices) {
                    return "$dayNum ${months[monthIdx]}"
                }
            }
            clean
        } catch (_: Exception) {
            clean
        }
    }

    fun normalizePhoneMatchKey(raw: String?): String {
        val digits = raw?.filter { it.isDigit() }.orEmpty()
        if (digits.length >= 10) return digits.takeLast(10)
        if (digits.length >= 6) return digits
        return ""
    }

    @Synchronized
    fun saveCallerDirectoryJson(context: Context, jsonStr: String): Int {
        return try {
            val root = JSONObject(jsonStr)
            val defaultSchool = root.optString("schoolName", "").trim()
            val arr = root.optJSONArray("entries") ?: JSONArray()
            val mapObj = JSONObject()
            for (i in 0 until arr.length()) {
                val entry = arr.optJSONObject(i) ?: continue
                val key = normalizePhoneMatchKey(entry.optString("phone", ""))
                val name = entry.optString("name", "").trim()
                if (key.isEmpty() || name.isEmpty()) continue
                val role = entry.optString("role", "").trim()
                val kind = entry.optString("kind", "STAFF").trim().ifBlank { "STAFF" }
                val sch = entry.optString("schoolName", "").trim().ifBlank { defaultSchool }
                val packed = JSONObject().apply {
                    put("name", name)
                    put("role", role)
                    put("kind", kind)
                    put("schoolName", sch)
                    if (kind.equals("PARENT", ignoreCase = true) || kind.equals("ENQUIRY", ignoreCase = true)) {
                        put("studentSummary", entry.optString("studentSummary", "").trim())
                        put("relationLabel", entry.optString("relationLabel", "").trim())
                        put("fatherName", entry.optString("fatherName", "").trim())
                        put("primaryStudentId", entry.optString("primaryStudentId", "").trim())
                        put("dueAmount", entry.optLong("dueAmount", 0L))
                        put("unpaidMonthsCount", entry.optInt("unpaidMonthsCount", 0))
                        put("promiseDate", entry.optString("promiseDate", "").trim())
                        put("promisedAmount", entry.optLong("promisedAmount", 0L))
                        put("nextCallDate", entry.optString("nextCallDate", "").trim())
                        put("solvedToday", entry.optBoolean("solvedToday", false))
                        put("settled", entry.optBoolean("settled", false))
                        put("lastNote", entry.optString("lastNote", "").trim())
                        put("absentToday", entry.optBoolean("absentToday", false))
                        put("enquiryId", entry.optString("enquiryId", "").trim())
                        put("enquiryStage", entry.optString("enquiryStage", "").trim())
                        put("enquiryFollowUpDate", entry.optString("enquiryFollowUpDate", "").trim())
                        put("enquiryVisitDate", entry.optString("enquiryVisitDate", "").trim())
                        put("enquiryNote", entry.optString("enquiryNote", "").trim())
                        put("counsellorName", entry.optString("counsellorName", "").trim())
                    }
                }
                mapObj.put(key, packed)
            }
            prefs(context).edit()
                .putString(KEY_CALLER_DIR_JSON, mapObj.toString())
                .putString(KEY_CALLER_DIR_SCHOOL, defaultSchool)
                .apply()
            mapObj.length()
        } catch (_: Exception) {
            getCallerDirectoryCount(context)
        }
    }

    fun getCallerDirectoryCount(context: Context): Int {
        val raw = prefs(context).getString(KEY_CALLER_DIR_JSON, "{}") ?: "{}"
        return try {
            JSONObject(raw).length()
        } catch (_: Exception) {
            0
        }
    }

    fun getCallerDirectorySchoolName(context: Context): String =
        prefs(context).getString(KEY_CALLER_DIR_SCHOOL, "")?.trim().orEmpty()

    fun findCallerEntry(context: Context, rawPhone: String?): CallerDirectoryMatch? {
        val cleanKey = normalizePhoneMatchKey(rawPhone)
        if (cleanKey.isEmpty()) return null
        val p = prefs(context)
        val rawMap = p.getString(KEY_CALLER_DIR_JSON, "{}") ?: "{}"
        val defaultSchool = p.getString(KEY_CALLER_DIR_SCHOOL, "")?.trim().orEmpty()
        return try {
            val mapObj = JSONObject(rawMap)
            var matched = mapObj.optJSONObject(cleanKey)
            var matchedKey = cleanKey
            if (matched == null && cleanKey.length >= 7) {
                val keys = mapObj.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    if (k.length >= 7 && (cleanKey.endsWith(k) || k.endsWith(cleanKey))) {
                        matched = mapObj.optJSONObject(k)
                        matchedKey = k
                        break
                    }
                }
            }
            if (matched == null) return null
            val name = matched.optString("name", "").trim()
            if (name.isEmpty()) return null
            val role = matched.optString("role", "").trim()
            val kind = matched.optString("kind", "STAFF").trim().ifBlank { "STAFF" }
            val schoolName = matched.optString("schoolName", "").trim()
                .ifBlank { defaultSchool }
                .ifBlank { "School" }
            CallerDirectoryMatch(
                schoolName = schoolName,
                name = name,
                role = role,
                last10 = matchedKey,
                kind = kind,
                studentSummary = matched.optString("studentSummary", "").trim(),
                relationLabel = matched.optString("relationLabel", "").trim(),
                fatherName = matched.optString("fatherName", "").trim(),
                primaryStudentId = matched.optString("primaryStudentId", "").trim(),
                dueAmount = matched.optLong("dueAmount", 0L),
                unpaidMonthsCount = matched.optInt("unpaidMonthsCount", 0),
                promiseDate = matched.optString("promiseDate", "").trim(),
                promisedAmount = matched.optLong("promisedAmount", 0L),
                nextCallDate = matched.optString("nextCallDate", "").trim(),
                solvedToday = matched.optBoolean("solvedToday", false),
                settled = matched.optBoolean("settled", false),
                lastNote = matched.optString("lastNote", "").trim(),
                absentToday = matched.optBoolean("absentToday", false),
                enquiryId = matched.optString("enquiryId", "").trim(),
                enquiryStage = matched.optString("enquiryStage", "").trim(),
                enquiryFollowUpDate = matched.optString("enquiryFollowUpDate", "").trim(),
                enquiryVisitDate = matched.optString("enquiryVisitDate", "").trim(),
                enquiryNote = matched.optString("enquiryNote", "").trim(),
                counsellorName = matched.optString("counsellorName", "").trim()
            )
        } catch (_: Exception) {
            null
        }
    }

    fun isBusGpsActive(context: Context): Boolean =
        prefs(context).getBoolean(KEY_BUS_GPS_ACTIVE, false)

    fun setBusGpsActive(context: Context, active: Boolean) {
        prefs(context).edit().putBoolean(KEY_BUS_GPS_ACTIVE, active).apply()
    }

    fun getBusGpsConfigJson(context: Context): String =
        prefs(context).getString(KEY_BUS_GPS_CONFIG_JSON, "")?.trim().orEmpty()

    @Synchronized
    fun saveBusGpsConfig(context: Context, jsonStr: String) {
        try {
            val obj = JSONObject(jsonStr)
            val editor = prefs(context).edit()
            editor.putString(KEY_BUS_GPS_CONFIG_JSON, obj.toString())
            val token = obj.optString("authToken", "").trim()
            if (token.isNotEmpty()) {
                editor.putString(KEY_BUS_GPS_AUTH_TOKEN, token)
            }
            editor.putBoolean(KEY_BUS_GPS_ACTIVE, true)
            editor.apply()
        } catch (_: Exception) {}
    }

    @Synchronized
    fun updateBusGpsStops(context: Context, currentStop: String?, completedStopsJson: String?) {
        try {
            val raw = getBusGpsConfigJson(context)
            if (raw.isEmpty()) return
            val obj = JSONObject(raw)
            if (!currentStop.isNullOrBlank()) {
                obj.put("currentStop", currentStop.trim())
            }
            if (!completedStopsJson.isNullOrBlank()) {
                obj.put("completedStops", JSONArray(completedStopsJson))
            }
            prefs(context).edit().putString(KEY_BUS_GPS_CONFIG_JSON, obj.toString()).apply()
        } catch (_: Exception) {}
    }

    fun updateBusGpsAuthToken(context: Context, token: String?) {
        val clean = token?.trim().orEmpty()
        if (clean.isEmpty()) return
        prefs(context).edit().putString(KEY_BUS_GPS_AUTH_TOKEN, clean).apply()
    }

    fun getBusGpsAuthToken(context: Context): String =
        prefs(context).getString(KEY_BUS_GPS_AUTH_TOKEN, "")?.trim().orEmpty()

    @Synchronized
    fun savePendingUpiProofsJson(context: Context, jsonStr: String) {
        try {
            val arr = JSONArray(jsonStr.ifBlank { "[]" })
            val clean = JSONArray()
            for (i in 0 until arr.length()) {
                if (clean.length() >= 25) break
                val item = arr.optJSONObject(i) ?: continue
                if (item.optString("proofId", "").isNotBlank()) {
                    clean.put(item)
                }
            }
            prefs(context).edit().putString(KEY_PENDING_UPI_PROOFS, clean.toString()).apply()
        } catch (_: Exception) {}
    }

    fun getPendingUpiProofsJson(context: Context): String =
        prefs(context).getString(KEY_PENDING_UPI_PROOFS, "[]")?.ifBlank { "[]" } ?: "[]"

    fun getPendingUpiProofsList(context: Context): List<JSONObject> {
        val raw = getPendingUpiProofsJson(context)
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    if (obj.optString("proofId", "").isNotBlank()) add(obj)
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    @Synchronized
    fun upsertPendingUpiProof(context: Context, item: JSONObject): Int {
        val targetId = item.optString("proofId", "").trim()
        if (targetId.isEmpty()) return getPendingUpiProofsList(context).size
        val existing = getPendingUpiProofsList(context)
        val next = JSONArray()
        next.put(item)
        var count = 1
        for (old in existing) {
            if (count >= 25) break
            if (old.optString("proofId", "").trim() == targetId) continue
            next.put(old)
            count++
        }
        prefs(context).edit().putString(KEY_PENDING_UPI_PROOFS, next.toString()).apply()
        return count
    }

    @Synchronized
    fun removePendingUpiProof(context: Context, proofId: String?): Int {
        val cleanId = proofId?.trim().orEmpty()
        val existing = getPendingUpiProofsList(context)
        if (cleanId.isEmpty()) return existing.size
        val next = JSONArray()
        var count = 0
        for (item in existing) {
            if (item.optString("proofId", "").trim() == cleanId) continue
            next.put(item)
            count++
        }
        prefs(context).edit().putString(KEY_PENDING_UPI_PROOFS, next.toString()).apply()
        return count
    }

    fun isNativeBootVideoEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_BOOT_VIDEO_ENABLED, true)

    fun setNativeBootVideoEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_BOOT_VIDEO_ENABLED, enabled).apply()
    }

    fun getNativeBootFirstVideoUrl(context: Context): String =
        prefs(context).getString(KEY_BOOT_VIDEO_FIRST_URL, "")?.trim().orEmpty()

    fun setNativeBootFirstVideoUrl(context: Context, url: String?) {
        prefs(context).edit().putString(KEY_BOOT_VIDEO_FIRST_URL, url?.trim().orEmpty()).apply()
    }

    fun getNativeBootRepeatVideoUrl(context: Context): String =
        prefs(context).getString(KEY_BOOT_VIDEO_REPEAT_URL, "")?.trim().orEmpty()

    fun setNativeBootRepeatVideoUrl(context: Context, url: String?) {
        prefs(context).edit().putString(KEY_BOOT_VIDEO_REPEAT_URL, url?.trim().orEmpty()).apply()
    }

    fun hasSeenNativeFirstBootVideo(context: Context): Boolean =
        prefs(context).getBoolean(KEY_BOOT_VIDEO_SEEN_FIRST, false)

    fun setSeenNativeFirstBootVideo(context: Context, seen: Boolean) {
        prefs(context).edit().putBoolean(KEY_BOOT_VIDEO_SEEN_FIRST, seen).apply()
    }

    fun saveCachedSchoolSplashBrand(
        context: Context,
        schoolId: String?,
        schoolName: String?,
        logoUrl: String?,
        developerName: String?
    ) {
        val editor = prefs(context).edit()
        val sid = schoolId?.trim().orEmpty()
        val sname = schoolName?.trim().orEmpty()
        val dname = developerName?.trim().orEmpty()
        if (sid.isNotEmpty()) editor.putString(KEY_CACHED_SCHOOL_ID, sid)
        if (sname.isNotEmpty()) editor.putString(KEY_CACHED_SCHOOL_NAME, sname)
        if (logoUrl != null) editor.putString(KEY_CACHED_SCHOOL_LOGO_URL, logoUrl.trim())
        if (developerName != null) editor.putString(KEY_CACHED_SCHOOL_DEV_NAME, dname)
        editor.apply()
    }

    fun getCachedSchoolId(context: Context): String =
        prefs(context).getString(KEY_CACHED_SCHOOL_ID, "")?.trim().orEmpty()

    fun getCachedSchoolName(context: Context): String =
        prefs(context).getString(KEY_CACHED_SCHOOL_NAME, "")?.trim().orEmpty()

    fun getCachedSchoolLogoUrl(context: Context): String =
        prefs(context).getString(KEY_CACHED_SCHOOL_LOGO_URL, "")?.trim().orEmpty()

    fun getCachedSchoolDeveloperName(context: Context): String =
        prefs(context).getString(KEY_CACHED_SCHOOL_DEV_NAME, "")?.trim().orEmpty()

    @Synchronized
    fun recordTamperAttempt(context: Context, reason: String?) {
        val cleanReason = reason?.trim()?.take(160).orEmpty().ifBlank { "Uninstall / Tamper Attempt" }
        val now = System.currentTimeMillis()
        try {
            val raw = prefs(context).getString(KEY_TAMPER_ATTEMPTS_JSON, "[]") ?: "[]"
            val arr = try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
            if (arr.length() > 0) {
                val latest = arr.optJSONObject(0)
                if (latest != null &&
                    latest.optString("reason", "") == cleanReason &&
                    now - latest.optLong("atMs", 0L) < 2500L
                ) {
                    return
                }
            }
            val next = JSONArray()
            next.put(JSONObject().apply {
                put("reason", cleanReason)
                put("atMs", now)
            })
            val keepMax = 25
            for (i in 0 until minOf(arr.length(), keepMax - 1)) {
                val item = arr.optJSONObject(i) ?: continue
                next.put(item)
            }
            prefs(context).edit().putString(KEY_TAMPER_ATTEMPTS_JSON, next.toString()).apply()
        } catch (_: Exception) {}
    }

    fun getTamperAttemptsJson(context: Context): String {
        return try {
            prefs(context).getString(KEY_TAMPER_ATTEMPTS_JSON, "[]")?.takeIf { it.isNotBlank() } ?: "[]"
        } catch (_: Exception) {
            "[]"
        }
    }

    @Synchronized
    fun clearTamperAttempts(context: Context) {
        try {
            prefs(context).edit().remove(KEY_TAMPER_ATTEMPTS_JSON).apply()
        } catch (_: Exception) {}
    }

    // ── SIM Missed Call -> WhatsApp Bot & Offline Queue ──────────────────────
    @Synchronized
    fun saveSimMissedCallBotConfig(context: Context, jsonStr: String) {
        try {
            val obj = JSONObject(jsonStr)
            val botUrl = obj.optString("botServerUrl", "").trim().trimEnd('/')
            val hasUrl = botUrl.startsWith("https://", ignoreCase = true) ||
                botUrl.startsWith("http://", ignoreCase = true)
            val enabled = obj.optBoolean("enabled", false) && hasUrl
            val pin = obj.optString("botDashboardPin", "").trim()
            val slotId = obj.optInt("slotId", 1).coerceIn(1, 5)
            val includeUnknown = obj.optBoolean("includeUnknownCallers", true)
            prefs(context).edit()
                .putBoolean(KEY_SIM_MISSED_BOT_ENABLED, enabled)
                .putString(KEY_SIM_MISSED_BOT_URL, if (hasUrl) botUrl else "")
                .putString(KEY_SIM_MISSED_BOT_PIN, pin)
                .putInt(KEY_SIM_MISSED_BOT_SLOT_ID, slotId)
                .putBoolean(KEY_SIM_MISSED_BOT_INCLUDE_UNKNOWN, includeUnknown)
                .apply()
        } catch (_: Exception) {}
    }

    fun isSimMissedCallBotEnabled(context: Context): Boolean =
        prefs(context).getBoolean(KEY_SIM_MISSED_BOT_ENABLED, false) &&
            getSimMissedCallBotUrl(context).isNotEmpty()

    fun isSimMissedCallBotIncludeUnknown(context: Context): Boolean =
        prefs(context).getBoolean(KEY_SIM_MISSED_BOT_INCLUDE_UNKNOWN, true)

    fun getSimMissedCallBotUrl(context: Context): String =
        prefs(context).getString(KEY_SIM_MISSED_BOT_URL, "")?.trim()?.trimEnd('/') ?: ""

    fun getSimMissedCallBotPin(context: Context): String =
        prefs(context).getString(KEY_SIM_MISSED_BOT_PIN, "")?.trim() ?: ""

    fun getSimMissedCallBotSlotId(context: Context): Int =
        prefs(context).getInt(KEY_SIM_MISSED_BOT_SLOT_ID, 1).coerceIn(1, 5)

    @Synchronized
    fun tryAcquireSimMissedCallDispatchSlot(
        context: Context,
        phone10: String,
        cooldownMs: Long = 12L * 60L * 60L * 1000L
    ): Boolean {
        val clean = normalizePhoneMatchKey(phone10)
        if (clean.length != 10) return false
        val p = prefs(context)
        val now = System.currentTimeMillis()
        val raw = p.getString(KEY_SIM_MISSED_BOT_COOLDOWNS, "{}") ?: "{}"
        val obj = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
        val lastAt = obj.optLong(clean, 0L)
        if (lastAt > 0L && now - lastAt < cooldownMs) {
            return false
        }
        val pruned = JSONObject()
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            val ts = obj.optLong(k, 0L)
            if (ts > 0L && now - ts < cooldownMs) {
                pruned.put(k, ts)
            }
        }
        pruned.put(clean, now)
        p.edit().putString(KEY_SIM_MISSED_BOT_COOLDOWNS, pruned.toString()).apply()
        return true
    }

    @Synchronized
    fun recordSimMissedCallBotDispatchLog(
        context: Context,
        phone10: String,
        callerName: String,
        status: String,
        reason: String
    ) {
        try {
            val entry = JSONObject().apply {
                put("phone", phone10)
                put("callerName", callerName.trim())
                put("status", status)
                put("reason", reason.trim())
                put("atMs", System.currentTimeMillis())
            }
            prefs(context).edit().putString(KEY_SIM_MISSED_BOT_LAST_LOG, entry.toString()).apply()
        } catch (_: Exception) {}
    }

    @Synchronized
    fun enqueuePendingSimMissedCall(
        context: Context,
        phone10: String,
        callerName: String,
        callerKind: String
    ) {
        val clean = normalizePhoneMatchKey(phone10)
        if (clean.length != 10) return
        try {
            val p = prefs(context)
            val now = System.currentTimeMillis()
            val maxAgeMs = 10L * 60L * 60L * 1000L
            val raw = p.getString(KEY_SIM_MISSED_BOT_OFFLINE_QUEUE, "[]") ?: "[]"
            val arr = try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
            val next = JSONArray()
            next.put(JSONObject().apply {
                put("phone", clean)
                put("callerName", callerName.trim().take(80))
                put("callerKind", callerKind.trim().ifBlank { "UNKNOWN" })
                put("queuedAtMs", now)
            })
            var kept = 1
            for (i in 0 until arr.length()) {
                if (kept >= 30) break
                val item = arr.optJSONObject(i) ?: continue
                val existingPhone = item.optString("phone", "")
                val qAt = item.optLong("queuedAtMs", 0L)
                if (existingPhone == clean) continue
                if (qAt <= 0L || now - qAt > maxAgeMs) continue
                next.put(item)
                kept++
            }
            p.edit().putString(KEY_SIM_MISSED_BOT_OFFLINE_QUEUE, next.toString()).apply()
        } catch (_: Exception) {}
    }

    @Synchronized
    fun getPendingSimMissedCalls(context: Context): List<JSONObject> {
        val out = mutableListOf<JSONObject>()
        try {
            val p = prefs(context)
            val now = System.currentTimeMillis()
            val maxAgeMs = 10L * 60L * 60L * 1000L
            val raw = p.getString(KEY_SIM_MISSED_BOT_OFFLINE_QUEUE, "[]") ?: "[]"
            val arr = try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
            val valid = JSONArray()
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val qAt = item.optLong("queuedAtMs", 0L)
                if (qAt > 0L && now - qAt <= maxAgeMs && item.optString("phone", "").length == 10) {
                    out.add(item)
                    valid.put(item)
                }
            }
            if (valid.length() != arr.length()) {
                p.edit().putString(KEY_SIM_MISSED_BOT_OFFLINE_QUEUE, valid.toString()).apply()
            }
        } catch (_: Exception) {}
        return out
    }

    @Synchronized
    fun removePendingSimMissedCall(context: Context, phone10: String) {
        val clean = normalizePhoneMatchKey(phone10)
        if (clean.isEmpty()) return
        try {
            val p = prefs(context)
            val raw = p.getString(KEY_SIM_MISSED_BOT_OFFLINE_QUEUE, "[]") ?: "[]"
            val arr = try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
            val next = JSONArray()
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                if (item.optString("phone", "") == clean) continue
                next.put(item)
            }
            p.edit().putString(KEY_SIM_MISSED_BOT_OFFLINE_QUEUE, next.toString()).apply()
        } catch (_: Exception) {}
    }

    fun getSimMissedCallBotStatusJson(context: Context): String {
        return try {
            val lastRaw = prefs(context).getString(KEY_SIM_MISSED_BOT_LAST_LOG, "")?.trim().orEmpty()
            val lastObj = if (lastRaw.isNotEmpty()) {
                try { JSONObject(lastRaw) } catch (_: Exception) { null }
            } else null
            JSONObject().apply {
                put("supported", true)
                put("enabled", isSimMissedCallBotEnabled(context))
                put("botServerUrl", getSimMissedCallBotUrl(context))
                put("slotId", getSimMissedCallBotSlotId(context))
                put("includeUnknownCallers", isSimMissedCallBotIncludeUnknown(context))
                put("pendingQueueCount", getPendingSimMissedCalls(context).size)
                if (lastObj != null) {
                    put("lastDispatch", lastObj)
                }
            }.toString()
        } catch (_: Exception) {
            """{"supported":true,"enabled":false,"botServerUrl":"","slotId":1,"includeUnknownCallers":true}"""
        }
    }

    fun setUnknownRingingCall(context: Context, rawPhone: String?) {
        val clean = normalizePhoneMatchKey(rawPhone)
        if (clean.length != 10) return
        prefs(context).edit()
            .putString(KEY_UNKNOWN_RINGING_PHONE, clean)
            .putLong(KEY_UNKNOWN_RINGING_AT_MS, System.currentTimeMillis())
            .putBoolean(KEY_UNKNOWN_RINGING_ANSWERED, false)
            .apply()
    }

    fun markUnknownRingingAnswered(context: Context) {
        val p = prefs(context)
        val atMs = p.getLong(KEY_UNKNOWN_RINGING_AT_MS, 0L)
        if (atMs > 0L && System.currentTimeMillis() - atMs < 20L * 60L * 1000L) {
            p.edit().putBoolean(KEY_UNKNOWN_RINGING_ANSWERED, true).apply()
        }
    }

    fun consumeUnknownRingingIfUnanswered(context: Context): Pair<String, Boolean>? {
        val p = prefs(context)
        val phone = p.getString(KEY_UNKNOWN_RINGING_PHONE, "")?.trim().orEmpty()
        val atMs = p.getLong(KEY_UNKNOWN_RINGING_AT_MS, 0L)
        val answered = p.getBoolean(KEY_UNKNOWN_RINGING_ANSWERED, false)
        p.edit()
            .remove(KEY_UNKNOWN_RINGING_PHONE)
            .remove(KEY_UNKNOWN_RINGING_AT_MS)
            .remove(KEY_UNKNOWN_RINGING_ANSWERED)
            .apply()
        if (phone.length != 10 || atMs <= 0L || System.currentTimeMillis() - atMs > 20L * 60L * 1000L) {
            return null
        }
        return Pair(phone, answered)
    }
}
