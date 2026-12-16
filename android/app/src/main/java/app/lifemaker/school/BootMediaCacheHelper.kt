package app.lifemaker.school

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

data class BootVideoCandidate(
    val uri: Uri,
    val slot: String,
    val isBundled: Boolean
)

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

    private fun getBundledRawResId(context: Context, slot: String): Int {
        val ctx = context.applicationContext
        val resName = if (slot == "repeat") "boot_video_repeat" else "boot_video_first"
        val byPkg = try {
            ctx.resources.getIdentifier(resName, "raw", ctx.packageName)
        } catch (_: Exception) {
            0
        }
        if (byPkg != 0) return byPkg
        return try {
            ctx.resources.getIdentifier(resName, "raw", "app.lifemaker.school")
        } catch (_: Exception) {
            0
        }
    }

    private fun bundledResourceUri(context: Context, resId: Int): Uri {
        val ctx = context.applicationContext
        return Uri.parse("android.resource://${ctx.packageName}/$resId")
    }

    private fun extractVideoSourceToken(rawUrl: String?): String {
        val clean = rawUrl?.trim().orEmpty()
        if (clean.isEmpty()) return ""
        val lower = clean.lowercase(Locale.US)
        if (lower.startsWith("fbmedia://") || lower.startsWith("rtdbmedia://")) {
            return lower.trimEnd('/')
        }
        return try {
            val uri = Uri.parse(clean)
            val mediaId = uri.getQueryParameter("mediaId")?.trim().orEmpty()
            if (mediaId.isNotEmpty()) return "media:$mediaId"
            val fileId = uri.getQueryParameter("fileId")?.trim().orEmpty()
            if (fileId.isNotEmpty()) return "file:$fileId"
            val idParam = uri.getQueryParameter("id")?.trim().orEmpty()
            if (idParam.isNotEmpty() && lower.contains("drive.google.com")) return "drive:$idParam"
            clean.trimEnd('/').lowercase(Locale.US)
        } catch (_: Exception) {
            clean.trimEnd('/').lowercase(Locale.US)
        }
    }

    fun isSameVideoSource(a: String?, b: String?): Boolean {
        val cleanA = a?.trim().orEmpty()
        val cleanB = b?.trim().orEmpty()
        if (cleanA.isEmpty() || cleanB.isEmpty()) return false
        if (cleanA.equals(cleanB, ignoreCase = true)) return true
        val tokenA = extractVideoSourceToken(cleanA)
        val tokenB = extractVideoSourceToken(cleanB)
        return tokenA.isNotEmpty() && tokenA == tokenB
    }

    fun resolvePlayableBootVideoCandidate(context: Context): BootVideoCandidate? {
        val ctx = context.applicationContext
        if (!AppPrefs.isNativeBootVideoEnabled(ctx)) return null

        val firstFile = getFirstVideoFile(ctx)
        val repeatFile = getRepeatVideoFile(ctx)
        val firstUrl = AppPrefs.getNativeBootFirstVideoUrl(ctx)
        val repeatUrl = AppPrefs.getNativeBootRepeatVideoUrl(ctx)
        val bundledFirstRef = BuildConfig.BUNDLED_FIRST_VIDEO_URL.trim()
        val bundledRepeatRef = BuildConfig.BUNDLED_REPEAT_VIDEO_URL.trim()

        val firstResId = getBundledRawResId(ctx, "first")
        val repeatResId = getBundledRawResId(ctx, "repeat")
        val seenFirst = AppPrefs.hasSeenNativeFirstBootVideo(ctx)

        val firstCandidate: BootVideoCandidate? = when {
            firstUrl.isNotEmpty() && !isSameVideoSource(firstUrl, bundledFirstRef) && isValidVideoFile(firstFile) ->
                BootVideoCandidate(Uri.fromFile(firstFile), "first", isBundled = false)
            firstResId != 0 && (firstUrl.isEmpty() || isSameVideoSource(firstUrl, bundledFirstRef)) ->
                BootVideoCandidate(bundledResourceUri(ctx, firstResId), "first", isBundled = true)
            isValidVideoFile(firstFile) && firstUrl.isNotEmpty() ->
                BootVideoCandidate(Uri.fromFile(firstFile), "first", isBundled = false)
            firstResId != 0 ->
                BootVideoCandidate(bundledResourceUri(ctx, firstResId), "first", isBundled = true)
            else -> null
        }

        val repeatCandidate: BootVideoCandidate? = when {
            repeatUrl.isNotEmpty() &&
                !isSameVideoSource(repeatUrl, bundledRepeatRef) &&
                !isSameVideoSource(repeatUrl, bundledFirstRef) &&
                isValidVideoFile(repeatFile) ->
                BootVideoCandidate(Uri.fromFile(repeatFile), "repeat", isBundled = false)
            repeatResId != 0 && (repeatUrl.isEmpty() || isSameVideoSource(repeatUrl, bundledRepeatRef)) ->
                BootVideoCandidate(bundledResourceUri(ctx, repeatResId), "repeat", isBundled = true)
            isValidVideoFile(repeatFile) && repeatUrl.isNotEmpty() ->
                BootVideoCandidate(Uri.fromFile(repeatFile), "repeat", isBundled = false)
            repeatUrl.isNotEmpty() && isSameVideoSource(repeatUrl, bundledFirstRef) && firstResId != 0 ->
                BootVideoCandidate(bundledResourceUri(ctx, firstResId), "repeat", isBundled = true)
            else -> null
        }

        return if (!seenFirst) {
            firstCandidate ?: repeatCandidate
        } else {
            repeatCandidate ?: firstCandidate
        }
    }

    fun resolvePlayableBootVideoFile(context: Context): Pair<File, String>? {
        val candidate = resolvePlayableBootVideoCandidate(context) ?: return null
        if (candidate.isBundled || candidate.uri.scheme != "file") return null
        val path = candidate.uri.path ?: return null
        return Pair(File(path), candidate.slot)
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

            val bundledFirstRef = BuildConfig.BUNDLED_FIRST_VIDEO_URL.trim()
            val bundledRepeatRef = BuildConfig.BUNDLED_REPEAT_VIDEO_URL.trim()
            val hasBundledFirst = getBundledRawResId(ctx, "first") != 0
            val hasBundledRepeat = getBundledRawResId(ctx, "repeat") != 0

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
            // Turn off boot video if Admin disabled it OR cleared both URLs in web portal
            val effectiveEnabled = videoEnabled && (firstRaw.isNotEmpty() || repeatRaw.isNotEmpty())
            AppPrefs.setNativeBootVideoEnabled(ctx, effectiveEnabled)

            val firstFile = getFirstVideoFile(ctx)
            val repeatFile = getRepeatVideoFile(ctx)
            val logoFile = getSchoolLogoFile(ctx)

            if (!effectiveEnabled || firstRaw.isEmpty()) {
                AppPrefs.setNativeBootFirstVideoUrl(ctx, "")
                if (firstFile.exists()) firstFile.delete()
            } else {
                AppPrefs.setNativeBootFirstVideoUrl(ctx, firstRaw)
                val matchesBundledFirst = hasBundledFirst && isSameVideoSource(firstRaw, bundledFirstRef)
                if (matchesBundledFirst) {
                    // Already bundled inside APK res/raw/boot_video_first.mp4 — skip network download
                    if (firstFile.exists()) firstFile.delete()
                } else {
                    val absFirst = resolveAbsoluteUrl(firstRaw)
                    if (absFirst.isNotEmpty() && (!isSameVideoSource(prevFirstUrl, firstRaw) || !isValidVideoFile(firstFile))) {
                        enqueueDownload(absFirst, firstFile, isVideo = true)
                    }
                }
            }

            if (!effectiveEnabled || repeatRaw.isEmpty()) {
                AppPrefs.setNativeBootRepeatVideoUrl(ctx, "")
                if (repeatFile.exists()) repeatFile.delete()
            } else {
                AppPrefs.setNativeBootRepeatVideoUrl(ctx, repeatRaw)
                val matchesBundledRepeat =
                    (hasBundledRepeat && isSameVideoSource(repeatRaw, bundledRepeatRef)) ||
                    (hasBundledFirst && isSameVideoSource(repeatRaw, bundledFirstRef))
                if (matchesBundledRepeat) {
                    // Already bundled inside APK res/raw — skip network download
                    if (repeatFile.exists()) repeatFile.delete()
                } else {
                    val absRepeat = resolveAbsoluteUrl(repeatRaw)
                    if (absRepeat.isNotEmpty() && (!isSameVideoSource(prevRepeatUrl, repeatRaw) || !isValidVideoFile(repeatFile))) {
                        enqueueDownload(absRepeat, repeatFile, isVideo = true)
                    }
                }
            }

            val lowerLogo = logoUrlRaw.lowercase(Locale.US)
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
