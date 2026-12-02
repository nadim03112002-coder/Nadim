package app.lifemaker.school

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

object BootMediaCacheHelper {
    private const val FILE_FIRST_VIDEO = "boot_video_first.mp4"
    private const val FILE_REPEAT_VIDEO = "boot_video_repeat.mp4"
    private const val FILE_SCHOOL_LOGO = "school_splash_logo.png"
    private const val MAX_VIDEO_BYTES = 22L * 1024L * 1024L

    private val executor = Executors.newSingleThreadExecutor()
    private val inFlightUrls = ConcurrentHashMap<String, Boolean>()

    fun getFirstVideoFile(context: Context): File =
        File(context.applicationContext.filesDir, FILE_FIRST_VIDEO)

    fun getRepeatVideoFile(context: Context): File =
        File(context.applicationContext.filesDir, FILE_REPEAT_VIDEO)

    fun getSchoolLogoFile(context: Context): File =
        File(context.applicationContext.filesDir, FILE_SCHOOL_LOGO)

    fun resolvePlayableBootVideoFile(context: Context): Pair<File, String>? {
        val ctx = context.applicationContext
        if (!AppPrefs.isNativeBootVideoEnabled(ctx)) return null

        val firstFile = getFirstVideoFile(ctx)
        val repeatFile = getRepeatVideoFile(ctx)
        val firstValid = isValidVideoFile(firstFile) && AppPrefs.getNativeBootFirstVideoUrl(ctx).isNotEmpty()
        val repeatValid = isValidVideoFile(repeatFile) && AppPrefs.getNativeBootRepeatVideoUrl(ctx).isNotEmpty()
        val seenFirst = AppPrefs.hasSeenNativeFirstBootVideo(ctx)

        return if (!seenFirst) {
            when {
                firstValid -> Pair(firstFile, "first")
                repeatValid -> Pair(repeatFile, "repeat")
                else -> null
            }
        } else {
            when {
                repeatValid -> Pair(repeatFile, "repeat")
                firstValid -> Pair(firstFile, "first")
                else -> null
            }
        }
    }

    fun loadCachedSchoolLogoBitmap(context: Context): Bitmap? {
        return try {
            val file = getSchoolLogoFile(context)
            if (!file.exists() || file.length() < 64L) return null
            BitmapFactory.decodeFile(file.absolutePath)
        } catch (_: Exception) {
            null
        }
    }

    fun deleteCorruptVideoFile(context: Context, slot: String) {
        try {
            val target = if (slot == "repeat") getRepeatVideoFile(context) else getFirstVideoFile(context)
            if (target.exists()) target.delete()
        } catch (_: Exception) {}
    }

    private fun isValidVideoFile(file: File): Boolean {
        if (!file.exists() || file.length() < 1024L || file.length() > MAX_VIDEO_BYTES) return false
        return try {
            val head = ByteArray(16)
            file.inputStream().use { it.read(head) }
            val textHead = String(head, Charsets.US_ASCII).trimStart()
            // Never treat an HTML error response or JSON text as an MP4/WebM file
            if (textHead.startsWith("<") || textHead.startsWith("{")) return false
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun resolveAbsoluteUrl(rawUrl: String): String {
        val clean = rawUrl.trim()
        if (clean.isEmpty()) return ""
        if (clean.startsWith("https://", ignoreCase = true) || clean.startsWith("http://", ignoreCase = true)) {
            return clean
        }
        if (clean.startsWith("/")) {
            return BuildConfig.APP_BASE_URL.trimEnd('/') + clean
        }
        return ""
    }

    fun syncFromWebPayload(context: Context, jsonStr: String?) {
        val raw = jsonStr?.trim().orEmpty()
        if (raw.isEmpty()) return
        val ctx = context.applicationContext
        try {
            val obj = JSONObject(raw)
            val schoolId = obj.optString("schoolId", "").trim()
            val schoolName = obj.optString("schoolName", "").trim()
            val logoUrlRaw = obj.optString("schoolLogoUrl", "").trim()
            val devName = obj.optString("developerName", "").trim()
            val videoEnabled = obj.optBoolean("loadingVideoEnabled", true)
            val firstRaw = obj.optString("firstVideoUrl", "").trim()
            val repeatRaw = obj.optString("repeatVideoUrl", "").trim()

            val prevFirstUrl = AppPrefs.getNativeBootFirstVideoUrl(ctx)
            val prevRepeatUrl = AppPrefs.getNativeBootRepeatVideoUrl(ctx)
            val prevLogoUrl = AppPrefs.getCachedSchoolLogoUrl(ctx)
            val prevSchoolId = AppPrefs.getCachedSchoolId(ctx)

            if (prevSchoolId.isNotEmpty() && schoolId.isNotEmpty() && prevSchoolId != schoolId) {
                AppPrefs.setSeenNativeFirstBootVideo(ctx, false)
            }

            AppPrefs.saveCachedSchoolSplashBrand(
                ctx,
                schoolId = schoolId,
                schoolName = schoolName,
                logoUrl = logoUrlRaw,
                developerName = if (obj.has("developerName")) devName else null
            )
            AppPrefs.setNativeBootVideoEnabled(ctx, videoEnabled)

            val firstFile = getFirstVideoFile(ctx)
            val repeatFile = getRepeatVideoFile(ctx)
            val logoFile = getSchoolLogoFile(ctx)

            if (!videoEnabled || firstRaw.isEmpty()) {
                AppPrefs.setNativeBootFirstVideoUrl(ctx, "")
                if (firstFile.exists()) firstFile.delete()
            } else {
                AppPrefs.setNativeBootFirstVideoUrl(ctx, firstRaw)
                val absFirst = resolveAbsoluteUrl(firstRaw)
                if (absFirst.isNotEmpty() && (prevFirstUrl != firstRaw || !isValidVideoFile(firstFile))) {
                    enqueueDownload(absFirst, firstFile, isVideo = true)
                }
            }

            if (!videoEnabled || repeatRaw.isEmpty()) {
                AppPrefs.setNativeBootRepeatVideoUrl(ctx, "")
                if (repeatFile.exists()) repeatFile.delete()
            } else {
                AppPrefs.setNativeBootRepeatVideoUrl(ctx, repeatRaw)
                val absRepeat = resolveAbsoluteUrl(repeatRaw)
                if (absRepeat.isNotEmpty() && (prevRepeatUrl != repeatRaw || !isValidVideoFile(repeatFile))) {
                    enqueueDownload(absRepeat, repeatFile, isVideo = true)
                }
            }

            val lowerLogo = logoUrlRaw.lowercase()
            val isDefaultPlatformLogo =
                lowerLogo.isEmpty() ||
                lowerLogo.contains("schoolplus-splash-logo") ||
                lowerLogo.contains("/branding/") ||
                lowerLogo.contains("/icons/icon-")
            if (isDefaultPlatformLogo) {
                if (logoFile.exists() && prevLogoUrl != logoUrlRaw) {
                    logoFile.delete()
                }
            } else {
                val absLogo = resolveAbsoluteUrl(logoUrlRaw)
                if (absLogo.isNotEmpty() && (prevLogoUrl != logoUrlRaw || !logoFile.exists() || logoFile.length() < 64L)) {
                    enqueueDownload(absLogo, logoFile, isVideo = false)
                }
            }
        } catch (_: Exception) {}
    }

    fun saveBase64BootVideo(context: Context, slot: String?, base64Data: String?, sourceUrl: String?) {
        val ctx = context.applicationContext
        val cleanB64 = base64Data?.substringAfter("base64,", base64Data)?.trim().orEmpty()
        if (cleanB64.isEmpty()) return
        val cleanSlot = if (slot.equals("repeat", ignoreCase = true)) "repeat" else "first"
        val cleanSource = sourceUrl?.trim().orEmpty()
        executor.execute {
            try {
                val bytes = Base64.decode(cleanB64, Base64.DEFAULT)
                if (bytes.size < 1024 || bytes.size > MAX_VIDEO_BYTES) return@execute
                val target = if (cleanSlot == "repeat") getRepeatVideoFile(ctx) else getFirstVideoFile(ctx)
                val tmp = File(target.parentFile, "${target.name}.tmp")
                FileOutputStream(tmp).use { it.write(bytes) }
                if (isValidVideoFile(tmp)) {
                    if (target.exists()) target.delete()
                    tmp.renameTo(target)
                    if (cleanSource.isNotEmpty()) {
                        if (cleanSlot == "repeat") {
                            AppPrefs.setNativeBootRepeatVideoUrl(ctx, cleanSource)
                        } else {
                            AppPrefs.setNativeBootFirstVideoUrl(ctx, cleanSource)
                        }
                    }
                } else {
                    tmp.delete()
                }
            } catch (_: Exception) {}
        }
    }

    private fun enqueueDownload(urlStr: String, targetFile: File, isVideo: Boolean) {
        val taskKey = "${targetFile.name}::$urlStr"
        if (inFlightUrls.putIfAbsent(taskKey, true) != null) return
        executor.execute {
            try {
                downloadAtomically(urlStr, targetFile, isVideo)
            } finally {
                inFlightUrls.remove(taskKey)
            }
        }
    }

    private fun downloadAtomically(urlStr: String, targetFile: File, isVideo: Boolean) {
        var conn: HttpURLConnection? = null
        val tmpFile = File(targetFile.parentFile, "${targetFile.name}.tmp")
        try {
            val url = URL(urlStr)
            conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 15000
                readTimeout = 25000
                instanceFollowRedirects = true
                requestMethod = "GET"
                setRequestProperty("User-Agent", "SCHOOL-PLUS-Android/${BuildConfig.VERSION_NAME}")
            }
            val code = conn.responseCode
            if (code !in 200..299) return
            val ct = (conn.contentType ?: "").lowercase()
            if (ct.contains("text/html") || ct.contains("application/json")) return

            var total = 0L
            val maxBytes = if (isVideo) MAX_VIDEO_BYTES else 5L * 1024L * 1024L
            conn.inputStream.use { input ->
                FileOutputStream(tmpFile).use { output ->
                    val buf = ByteArray(16 * 1024)
                    while (true) {
                        val read = input.read(buf)
                        if (read <= 0) break
                        total += read
                        if (total > maxBytes) {
                            tmpFile.delete()
                            return
                        }
                        output.write(buf, 0, read)
                    }
                }
            }

            if (isVideo) {
                if (isValidVideoFile(tmpFile)) {
                    if (targetFile.exists()) targetFile.delete()
                    tmpFile.renameTo(targetFile)
                } else {
                    tmpFile.delete()
                }
            } else {
                val bmp = BitmapFactory.decodeFile(tmpFile.absolutePath)
                if (bmp != null && bmp.width >= 8 && bmp.height >= 8) {
                    bmp.recycle()
                    if (targetFile.exists()) targetFile.delete()
                    tmpFile.renameTo(targetFile)
                } else {
                    tmpFile.delete()
                }
            }
        } catch (_: Exception) {
            try {
                if (tmpFile.exists()) tmpFile.delete()
            } catch (_: Exception) {}
        } finally {
            try {
                conn?.disconnect()
            } catch (_: Exception) {}
        }
    }
}
