package app.lifemaker.school

import android.Manifest
import android.accessibilityservice.AccessibilityServiceInfo
import android.animation.ObjectAnimator
import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityManager
import android.app.DownloadManager
import android.app.admin.DevicePolicyManager
import android.app.role.RoleManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.CallLog
import android.provider.MediaStore
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityManager
import android.view.animation.LinearInterpolator
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.ServiceWorkerController
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import android.widget.VideoView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var splashOverlay: LinearLayout
    private lateinit var splashLogoImage: ImageView
    private lateinit var splashSchoolTitle: TextView
    private lateinit var nativeBootVideoContainer: FrameLayout
    private lateinit var nativeBootVideoView: VideoView
    private lateinit var offlineOverlay: LinearLayout
    private lateinit var networkBanner: TextView
    private lateinit var webAppBridge: WebAppBridge

    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraPhotoUri: Uri? = null
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var lastBackPressedAt: Long = 0L
    private var splashStartedAt: Long = 0L
    private var isHidingSplash: Boolean = false
    private var isHidingBootVideo: Boolean = false
    private var bootVideoSafetyRunnable: Runnable? = null
    private var hasMainFrameError: Boolean = false
    private var triedOfflineCacheFallback: Boolean = false
    private var lastRequestedMainUrl: String = ""
    private var activePrintWebView: WebView? = null
    @Volatile
    var wasNativeBootVideoPlayedThisLaunch: Boolean = false
    @Volatile
    var isNativeBootVideoShowing: Boolean = false
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private var wasOfflineBannerShown: Boolean = false
    private var activeOfflineCallTrackingId: String? = null
    private var activeOfflineCallPhone: String? = null
    private var activeOfflineCallStartedAt: Long = 0L
    private var pendingCallPermissionPhone: String? = null
    private var pendingCallPermissionTrackingId: String? = null
    private var pendingDeviceAdminSyncOnResume: Boolean = false
    private var pendingCallerIdStatusSyncOnResume: Boolean = false
    @Volatile
    var isExamSecureModeEnabled: Boolean = false
    @Volatile
    var isScreenCaptureBlockEnabled: Boolean = false
    private val examFocusHandler = Handler(Looper.getMainLooper())
    private var examFocusLossRunnable: Runnable? = null
    private var lastExamViolationDispatchedAt: Long = 0L
    @Volatile
    private var suppressFocusViolationUntilMs: Long = 0L
    @Volatile
    private var wasExamScreenPinned: Boolean = false

    private val appBaseHost: String by lazy {
        val parsed = try {
            Uri.parse(BuildConfig.APP_BASE_URL).host?.lowercase(Locale.US)
        } catch (_: Exception) {
            null
        }
        if (!parsed.isNullOrBlank()) parsed else "lmps27.vercel.app"
    }

    private fun isTrustedAppHost(host: String?): Boolean {
        val clean = host?.trim()?.lowercase(Locale.US)?.removePrefix("www.") ?: return false
        return clean.isNotEmpty() && clean == appBaseHost.removePrefix("www.")
    }

    private val trustedInternalHosts: Set<String> by lazy {
        setOf(
            appBaseHost,
            "nsta20-xi.vercel.app",
            "accounts.google.com",
            "nst2512-6a2e4.firebaseapp.com",
            "apis.google.com",
            "checkout.razorpay.com",
            "api.razorpay.com"
        )
    }

    private var lastBatteryLevel: Int = -1
    private var lastBatteryCharging: Boolean = false
    private var isBatteryReceiverRegistered: Boolean = false
    @Volatile
    var isAppInForeground: Boolean = false
    @Volatile
    var activeNstaCallJson: JSONObject? = null

    private var lastResumeTokenRefreshAt: Long = 0L

    private val fcmTokenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val token = intent?.getStringExtra(LifeMakerMessagingService.EXTRA_FCM_TOKEN) ?: return
            pushFcmTokenToWebView(token)
        }
    }

    private val tokenRefreshReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != VoiceGuardService.ACTION_REFRESH_FIREBASE_AUTH_TOKEN) return
            requestWebViewFirebaseAuthTokenRefresh(force = true)
        }
    }

    private val batteryChangedReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != Intent.ACTION_BATTERY_CHANGED) return
            handleBatteryIntent(intent, forcePush = false)
        }
    }

    private val incomingParentCallReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != ParentCallerAlertHelper.ACTION_INCOMING_PARENT_CALL) return
            val payload = intent.getStringExtra(ParentCallerAlertHelper.EXTRA_PARENT_PAYLOAD).orEmpty()
            if (payload.isNotBlank()) {
                pushIncomingParentCallToWebView(payload)
            }
        }
    }

    private val missedSchoolCallReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != ParentCallerAlertHelper.ACTION_MISSED_SCHOOL_CALL) return
            val payload = intent.getStringExtra(ParentCallerAlertHelper.EXTRA_MISSED_CALL_PAYLOAD).orEmpty()
            pushMissedSchoolCallToWebView(payload, openModal = false)
        }
    }

    private val busGpsReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != BusGpsForegroundService.ACTION_BUS_LOCATION_UPDATE) return
            val payload = intent.getStringExtra(BusGpsForegroundService.EXTRA_BUS_PAYLOAD).orEmpty()
            if (payload.isNotBlank()) {
                pushBusGpsLocationToWebView(payload)
            }
        }
    }

    private val nstaCallNativeActionReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != ParentCallOverlayService.ACTION_NSTA_CALL_NATIVE_ACTION) return
            val callId = intent.getStringExtra(ParentCallOverlayService.EXTRA_NSTA_CALL_ID).orEmpty().trim()
            val callAction = intent.getStringExtra(ParentCallOverlayService.EXTRA_NATIVE_ACTION).orEmpty().trim()
            val url = intent.getStringExtra(ParentCallOverlayService.EXTRA_NATIVE_CALL_URL).orEmpty().trim()
            if (callId.isNotEmpty() || callAction.isNotEmpty()) {
                pushNstaCallNativeActionToWebView(callId, callAction, url)
            }
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileUploadCallback
        fileUploadCallback = null
        if (callback == null) return@registerForActivityResult

        var uris: Array<Uri>? = null
        if (result.resultCode == Activity.RESULT_OK) {
            val data = result.data
            val clipData = data?.clipData
            if (clipData != null && clipData.itemCount > 0) {
                uris = Array(clipData.itemCount) { i -> clipData.getItemAt(i).uri }
            } else if (data?.data != null) {
                uris = arrayOf(data.data!!)
            } else if (pendingCameraPhotoUri != null) {
                uris = arrayOf(pendingCameraPhotoUri!!)
            }
        }
        pendingCameraPhotoUri = null
        callback.onReceiveValue(uris)
    }

    private val runtimePermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val webReq = pendingWebPermissionRequest
        pendingWebPermissionRequest = null
        if (webReq != null) {
            val grantedResources = mutableListOf<String>()
            for (res in webReq.resources) {
                when (res) {
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> {
                        if (results[Manifest.permission.CAMERA] == true ||
                            hasPermission(Manifest.permission.CAMERA)
                        ) {
                            grantedResources.add(res)
                        }
                    }
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                        if (results[Manifest.permission.RECORD_AUDIO] == true ||
                            hasPermission(Manifest.permission.RECORD_AUDIO)
                        ) {
                            grantedResources.add(res)
                        }
                    }
                }
            }
            if (grantedResources.isNotEmpty()) {
                webReq.grant(grantedResources.toTypedArray())
            } else {
                webReq.deny()
            }
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted && AppPrefs.isVoiceGuardEnabled(applicationContext)) {
            VoiceGuardService.startOrUpdate(applicationContext)
        }
    }

    private val callPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val phone = pendingCallPermissionPhone
        val trackingId = pendingCallPermissionTrackingId
        pendingCallPermissionPhone = null
        pendingCallPermissionTrackingId = null
        if (!phone.isNullOrBlank() && !trackingId.isNullOrBlank()) {
            dispatchOfflinePhoneIntent(phone, trackingId, useDirectCall = granted)
        }
    }

    private val callLogPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val granted = results[Manifest.permission.READ_CALL_LOG] == true || hasAutoCallLogPermission()
        if (::webView.isInitialized && webAppBridge.isTrustedHostActive) {
            webView.post {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('android-call-log-permission', { detail: { granted: $granted } }));",
                    null
                )
            }
        }
        pushCallerIdStatusToWebView()
    }

    private val callScreeningRoleLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        if (!hasCallerIdPhonePerms()) {
            try {
                callLogPermissionLauncher.launch(
                    arrayOf(
                        Manifest.permission.READ_PHONE_STATE,
                        Manifest.permission.READ_CALL_LOG
                    )
                )
                return@registerForActivityResult
            } catch (_: Exception) {}
        }
        pushCallerIdStatusToWebView()
    }

    private val deviceAdminLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        if (isDeviceAdminActive()) {
            AppPrefs.setDeviceAdminEnabledAt(applicationContext, System.currentTimeMillis())
        }
        pushDeviceAdminStatusToWebView()
    }

    private val locationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val granted =
            results[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            results[Manifest.permission.ACCESS_COARSE_LOCATION] == true ||
            BusGpsForegroundService.hasLocationPermission(applicationContext)
        if (granted && AppPrefs.isBusGpsActive(applicationContext)) {
            BusGpsForegroundService.startOrUpdate(applicationContext)
        }
        if (::webView.isInitialized && webAppBridge.isTrustedHostActive) {
            webView.post {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('android-location-permission', { detail: { granted: $granted } }));",
                    null
                )
            }
        }
    }

    private val upiPaymentLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val rawResponse = result.data?.getStringExtra("response").orEmpty()
        var parsedStatus = ""
        var txnRef = ""
        var approvalRefNo = ""
        if (rawResponse.isNotBlank()) {
            rawResponse.split("&").forEach { pair ->
                val parts = pair.split("=", limit = 2)
                if (parts.size == 2) {
                    val key = parts[0].trim().lowercase(Locale.US)
                    val value = Uri.decode(parts[1].trim())
                    when (key) {
                        "status" -> parsedStatus = value.uppercase(Locale.US)
                        "txnref", "txnid" -> if (txnRef.isEmpty()) txnRef = value
                        "approvalrefno" -> approvalRefNo = value
                    }
                }
            }
        }
        val finalStatus = when {
            parsedStatus.contains("SUCCESS") -> "SUCCESS"
            parsedStatus.contains("SUBMITTED") || parsedStatus.contains("PENDING") -> "SUBMITTED"
            parsedStatus.contains("FAIL") -> "FAILED"
            result.resultCode == Activity.RESULT_OK -> "RETURNED"
            else -> "RETURNED"
        }
        if (::webView.isInitialized && webAppBridge.isTrustedHostActive) {
            val safeStatus = JSONObject.quote(finalStatus)
            val safeTxnRef = JSONObject.quote(txnRef)
            val safeApproval = JSONObject.quote(approvalRefNo)
            val safeRaw = JSONObject.quote(rawResponse)
            val returnedAt = System.currentTimeMillis()
            webView.post {
                webView.evaluateJavascript(
                    """
                    (function() {
                      try {
                        window.dispatchEvent(new CustomEvent('native-upi-result', {
                          detail: {
                            status: $safeStatus,
                            txnRef: $safeTxnRef,
                            approvalRefNo: $safeApproval,
                            rawResponse: $safeRaw,
                            returnedAt: $returnedAt
                          }
                        }));
                      } catch (e) {}
                    })();
                    """.trimIndent(),
                    null
                )
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        NotificationHelper.ensureChannels(applicationContext)

        val rootContainer = findViewById<View>(R.id.rootContainer)
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { v, insets ->
            val sysBars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(sysBars.left, sysBars.top, sysBars.right, sysBars.bottom)
            insets
        }

        swipeRefresh = findViewById(R.id.swipeRefreshLayout)
        webView = findViewById(R.id.webView)
        splashOverlay = findViewById(R.id.splashOverlay)
        splashLogoImage = findViewById(R.id.splashLogoImage)
        splashSchoolTitle = findViewById(R.id.splashSchoolTitle)
        nativeBootVideoContainer = findViewById(R.id.nativeBootVideoContainer)
        nativeBootVideoView = findViewById(R.id.nativeBootVideoView)
        offlineOverlay = findViewById(R.id.offlineOverlay)
        networkBanner = findViewById(R.id.networkBanner)
        val retryButton = findViewById<Button>(R.id.retryButton)
        findViewById<TextView>(R.id.splashDeveloperCredit)?.let { devView ->
            val devName = AppPrefs.getCachedSchoolDeveloperName(applicationContext)
                .ifBlank { BuildConfig.DEVELOPER_NAME.trim() }
                .ifBlank { "NADIM ANWAR" }
            devView.text = "DEVELOPED BY ${devName.uppercase(Locale.US)}"
        }

        webView.setBackgroundColor(android.graphics.Color.BLACK)
        startNativeBootExperience()

        webAppBridge = WebAppBridge(this)

        configureWebView()

        swipeRefresh.isEnabled = false

        retryButton.setOnClickListener {
            performNativeHaptic("light")
            hasMainFrameError = false
            triedOfflineCacheFallback = false
            offlineOverlay.visibility = View.GONE
            splashOverlay.visibility = View.GONE
            nativeBootVideoContainer.visibility = View.GONE
            applyOfflineAwareCacheMode()
            val targetUrl = lastRequestedMainUrl.ifBlank { resolveLaunchUrl(intent) }
            if (webView.url.isNullOrBlank()) {
                webView.loadUrl(targetUrl)
            } else {
                webView.reload()
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (offlineOverlay.visibility == View.VISIBLE) {
                    handleRootDoubleBackExit()
                    return
                }
                webView.evaluateJavascript(
                    "(function(){try{return typeof window.__nstHandleBackPress==='function'?window.__nstHandleBackPress():'fallback';}catch(e){return 'fallback';}})()"
                ) { rawResult ->
                    val result = rawResult?.trim()?.trim('"') ?: "fallback"
                    when (result) {
                        "handled" -> {
                            lastBackPressedAt = 0L
                        }
                        "root" -> {
                            handleRootDoubleBackExit()
                        }
                        else -> {
                            if (webView.canGoBack()) {
                                webView.goBack()
                            } else {
                                handleRootDoubleBackExit()
                            }
                        }
                    }
                }
            }

            private fun handleRootDoubleBackExit() {
                val now = System.currentTimeMillis()
                if (now - lastBackPressedAt < 2000L) {
                    finish()
                } else {
                    lastBackPressedAt = now
                    Toast.makeText(
                        this@MainActivity,
                        "बाहर निकलने के लिए फिर से Back दबाएं",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
        })

        val initialUrl = resolveLaunchUrl(intent)
        lastRequestedMainUrl = initialUrl
        triedOfflineCacheFallback = false
        applyOfflineAwareCacheMode()
        if (!isNetworkConnected()) {
            wasOfflineBannerShown = true
            networkBanner.setBackgroundColor(Color.parseColor("#B45309"))
            networkBanner.text = "ऑफ़लाइन मोड — सेव किया गया ऐप खुल रहा है"
            networkBanner.visibility = View.VISIBLE
        }
        webView.loadUrl(initialUrl)

        requestNotificationPermissionIfNeeded()
        fetchAndRegisterFcmTokenIfConfigured()

        if (AppPrefs.isVoiceGuardEnabled(applicationContext) &&
            (AppPrefs.getInboxKeys(applicationContext).isNotEmpty() || AppPrefs.getSchoolId(applicationContext).isNotEmpty())
        ) {
            VoiceGuardService.startOrUpdate(applicationContext)
        }
    }

    private fun startNativeBootExperience() {
        val candidate = BootMediaCacheHelper.resolvePlayableBootVideoCandidate(applicationContext)
        if (candidate != null) {
            val slot = candidate.slot
            val isBundled = candidate.isBundled
            splashOverlay.visibility = View.GONE
            nativeBootVideoContainer.visibility = View.VISIBLE
            nativeBootVideoContainer.alpha = 1f
            nativeBootVideoContainer.scaleX = 1f
            nativeBootVideoContainer.scaleY = 1f
            isHidingBootVideo = false
            isNativeBootVideoShowing = true
            wasNativeBootVideoPlayedThisLaunch = true

            val prepareSafety = Runnable {
                if (!isFinishing && !isDestroyed && isNativeBootVideoShowing && !nativeBootVideoView.isPlaying) {
                    if (!isBundled) {
                        BootMediaCacheHelper.deleteCorruptVideoFile(applicationContext, slot)
                    }
                    wasNativeBootVideoPlayedThisLaunch = false
                    hideNativeBootVideoSmoothly()
                }
            }
            bootVideoSafetyRunnable = prepareSafety
            nativeBootVideoContainer.postDelayed(prepareSafety, 4000L)

            try {
                nativeBootVideoView.setOnPreparedListener { mp ->
                    bootVideoSafetyRunnable?.let { nativeBootVideoContainer.removeCallbacks(it) }
                    val maxPlaySafety = Runnable {
                        if (!isFinishing && !isDestroyed && isNativeBootVideoShowing) {
                            hideNativeBootVideoSmoothly()
                        }
                    }
                    bootVideoSafetyRunnable = maxPlaySafety
                    nativeBootVideoContainer.postDelayed(maxPlaySafety, 90000L)

                    try {
                        val vw = mp.videoWidth
                        val vh = mp.videoHeight
                        val cw = nativeBootVideoContainer.width
                        val ch = nativeBootVideoContainer.height
                        if (vw > 0 && vh > 0 && cw > 0 && ch > 0) {
                            val videoAspect = vw.toFloat() / vh.toFloat()
                            val containerAspect = cw.toFloat() / ch.toFloat()
                            val lp = nativeBootVideoView.layoutParams as? FrameLayout.LayoutParams
                            if (lp != null) {
                                if (videoAspect > containerAspect) {
                                    lp.width = cw
                                    lp.height = (cw / videoAspect).toInt().coerceAtLeast(1)
                                } else {
                                    lp.height = ch
                                    lp.width = (ch * videoAspect).toInt().coerceAtLeast(1)
                                }
                                lp.gravity = android.view.Gravity.CENTER
                                nativeBootVideoView.layoutParams = lp
                            }
                        }
                    } catch (_: Exception) {}

                    try {
                        mp.isLooping = false
                        mp.start()
                        if (slot == "first") {
                            AppPrefs.setSeenNativeFirstBootVideo(applicationContext, true)
                        }
                    } catch (_: Exception) {
                        wasNativeBootVideoPlayedThisLaunch = false
                        hideNativeBootVideoSmoothly()
                    }
                }

                nativeBootVideoView.setOnCompletionListener {
                    if (slot == "first") {
                        AppPrefs.setSeenNativeFirstBootVideo(applicationContext, true)
                    }
                    hideNativeBootVideoSmoothly()
                }

                nativeBootVideoView.setOnErrorListener { _, _, _ ->
                    bootVideoSafetyRunnable?.let { nativeBootVideoContainer.removeCallbacks(it) }
                    if (!isBundled) {
                        BootMediaCacheHelper.deleteCorruptVideoFile(applicationContext, slot)
                    }
                    wasNativeBootVideoPlayedThisLaunch = false
                    hideNativeBootVideoSmoothly()
                    true
                }

                nativeBootVideoView.setVideoURI(candidate.uri)
                return
            } catch (_: Exception) {
                bootVideoSafetyRunnable?.let { nativeBootVideoContainer.removeCallbacks(it) }
                wasNativeBootVideoPlayedThisLaunch = false
                isNativeBootVideoShowing = false
                nativeBootVideoContainer.visibility = View.GONE
            }
        }

        showSchoolLogoSplash()
    }

    private fun showSchoolLogoSplash() {
        nativeBootVideoContainer.visibility = View.GONE
        isNativeBootVideoShowing = false

        val cachedBmp = BootMediaCacheHelper.loadCachedSchoolLogoBitmap(applicationContext)
        if (cachedBmp != null) {
            splashLogoImage.setImageBitmap(cachedBmp)
        } else {
            splashLogoImage.setImageResource(R.drawable.splash_logo)
        }

        val resolvedSchoolName = BuildConfig.SCHOOL_NAME.trim()
            .ifBlank { AppPrefs.getCachedSchoolName(applicationContext) }
            .ifBlank { getString(R.string.app_name) }
        splashSchoolTitle.text = resolvedSchoolName

        splashStartedAt = System.currentTimeMillis()
        isHidingSplash = false
        splashOverlay.alpha = 1f
        splashOverlay.scaleX = 1f
        splashOverlay.scaleY = 1f
        splashOverlay.visibility = View.VISIBLE
    }

    private fun hideNativeBootVideoSmoothly() {
        if (!isNativeBootVideoShowing || isHidingBootVideo) return
        isHidingBootVideo = true
        bootVideoSafetyRunnable?.let { nativeBootVideoContainer.removeCallbacks(it) }
        bootVideoSafetyRunnable = null
        try {
            if (nativeBootVideoView.isPlaying) {
                nativeBootVideoView.stopPlayback()
            }
        } catch (_: Exception) {}
        nativeBootVideoContainer.animate()
            .alpha(0f)
            .scaleX(1.02f)
            .scaleY(1.02f)
            .setDuration(260L)
            .withEndAction {
                nativeBootVideoContainer.visibility = View.GONE
                nativeBootVideoContainer.alpha = 1f
                nativeBootVideoContainer.scaleX = 1f
                nativeBootVideoContainer.scaleY = 1f
                isNativeBootVideoShowing = false
                isHidingBootVideo = false
            }
            .start()
    }

    private fun hideSplashSmoothly() {
        if (splashOverlay.visibility != View.VISIBLE || isHidingSplash) return
        isHidingSplash = true
        val elapsed = System.currentTimeMillis() - splashStartedAt
        val waitMs = (850L - elapsed).coerceAtLeast(0L)
        splashOverlay.postDelayed({
            if (isFinishing || isDestroyed || splashOverlay.visibility != View.VISIBLE) return@postDelayed
            splashOverlay.animate()
                .alpha(0f)
                .scaleX(1.02f)
                .scaleY(1.02f)
                .setDuration(260L)
                .withEndAction {
                    splashOverlay.visibility = View.GONE
                    splashOverlay.alpha = 1f
                    splashOverlay.scaleX = 1f
                    splashOverlay.scaleY = 1f
                    isHidingSplash = false
                }
                .start()
        }, waitMs)
    }

    override fun onStart() {
        super.onStart()
        val filter = IntentFilter(LifeMakerMessagingService.ACTION_NEW_FCM_TOKEN)
        val tokenRefreshFilter = IntentFilter(VoiceGuardService.ACTION_REFRESH_FIREBASE_AUTH_TOKEN)
        val parentCallFilter = IntentFilter(ParentCallerAlertHelper.ACTION_INCOMING_PARENT_CALL)
        val missedCallFilter = IntentFilter(ParentCallerAlertHelper.ACTION_MISSED_SCHOOL_CALL)
        val busGpsFilter = IntentFilter(BusGpsForegroundService.ACTION_BUS_LOCATION_UPDATE)
        val nstaCallActionFilter = IntentFilter(ParentCallOverlayService.ACTION_NSTA_CALL_NATIVE_ACTION)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(fcmTokenReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
            registerReceiver(tokenRefreshReceiver, tokenRefreshFilter, Context.RECEIVER_NOT_EXPORTED)
            registerReceiver(incomingParentCallReceiver, parentCallFilter, Context.RECEIVER_NOT_EXPORTED)
            registerReceiver(missedSchoolCallReceiver, missedCallFilter, Context.RECEIVER_NOT_EXPORTED)
            registerReceiver(busGpsReceiver, busGpsFilter, Context.RECEIVER_NOT_EXPORTED)
            registerReceiver(nstaCallNativeActionReceiver, nstaCallActionFilter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(fcmTokenReceiver, filter)
            registerReceiver(tokenRefreshReceiver, tokenRefreshFilter)
            registerReceiver(incomingParentCallReceiver, parentCallFilter)
            registerReceiver(missedSchoolCallReceiver, missedCallFilter)
            registerReceiver(busGpsReceiver, busGpsFilter)
            registerReceiver(nstaCallNativeActionReceiver, nstaCallActionFilter)
        }
        registerBatteryReceiver()
        registerNetworkObserver()
    }

    override fun onStop() {
        isAppInForeground = false
        if (isNativeBootVideoShowing) {
            hideNativeBootVideoSmoothly()
        }
        val activeCall = activeNstaCallJson
        if (activeCall != null) {
            val phase = activeCall.optString("phase", "").trim().lowercase()
            if (phase == "ringing_incoming" || phase == "ringing_outgoing" || phase == "connecting" || phase == "connected") {
                ParentCallOverlayService.showNstaCall(applicationContext, activeCall)
            }
        }
        try {
            unregisterReceiver(fcmTokenReceiver)
        } catch (_: Exception) {}
        try {
            unregisterReceiver(tokenRefreshReceiver)
        } catch (_: Exception) {}
        try {
            unregisterReceiver(incomingParentCallReceiver)
        } catch (_: Exception) {}
        try {
            unregisterReceiver(missedSchoolCallReceiver)
        } catch (_: Exception) {}
        try {
            unregisterReceiver(busGpsReceiver)
        } catch (_: Exception) {}
        try {
            unregisterReceiver(nstaCallNativeActionReceiver)
        } catch (_: Exception) {}
        unregisterBatteryReceiver()
        unregisterNetworkObserver()
        super.onStop()
    }

    override fun onPause() {
        if (isExamSecureModeEnabled) {
            dispatchExamFocusViolation("app_backgrounded", isInMultiWindowModeCompat())
        }
        super.onPause()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!isExamSecureModeEnabled) return
        val currentlyPinned = isExamScreenPinned()
        if (wasExamScreenPinned && !currentlyPinned) {
            wasExamScreenPinned = false
            pushExamPinStateToWebView(false)
            dispatchExamFocusViolation("screen_unpinned", isInMultiWindowModeCompat())
        } else if (currentlyPinned) {
            wasExamScreenPinned = true
            pushExamPinStateToWebView(true)
        }
        if (hasFocus) {
            examFocusLossRunnable?.let { examFocusHandler.removeCallbacks(it) }
            examFocusLossRunnable = null
            if (suppressFocusViolationUntilMs > System.currentTimeMillis()) {
                suppressFocusViolationUntilMs = System.currentTimeMillis() + 450L
            }
        } else {
            examFocusLossRunnable?.let { examFocusHandler.removeCallbacks(it) }
            val runnable = Runnable {
                if (isExamSecureModeEnabled && !hasWindowFocus()) {
                    dispatchExamFocusViolation("overlay_or_focus_lost", isInMultiWindowModeCompat())
                }
            }
            examFocusLossRunnable = runnable
            examFocusHandler.postDelayed(runnable, 380L)
        }
    }

    override fun onMultiWindowModeChanged(isInMultiWindowMode: Boolean, newConfig: Configuration) {
        super.onMultiWindowModeChanged(isInMultiWindowMode, newConfig)
        if (isExamSecureModeEnabled && isInMultiWindowMode) {
            dispatchExamFocusViolation("multi_window_split", true)
        }
    }

    override fun onResume() {
        super.onResume()
        isAppInForeground = true
        fetchAndRegisterFcmTokenIfConfigured()
        if (AppPrefs.isVoiceGuardEnabled(applicationContext) &&
            (AppPrefs.getInboxKeys(applicationContext).isNotEmpty() || AppPrefs.getSchoolId(applicationContext).isNotEmpty())
        ) {
            VoiceGuardService.startOrUpdate(applicationContext)
        }
        val nowResumeMs = System.currentTimeMillis()
        if (nowResumeMs - lastResumeTokenRefreshAt > 20L * 60L * 1000L) {
            lastResumeTokenRefreshAt = nowResumeMs
            requestWebViewFirebaseAuthTokenRefresh(force = true)
        }
        val activeCall = activeNstaCallJson
        if (activeCall != null) {
            val activeId = activeCall.optString("callId", "").trim()
            ParentCallOverlayService.hideNstaCall(applicationContext, activeId)
        }
        if (pendingDeviceAdminSyncOnResume) {
            pendingDeviceAdminSyncOnResume = false
            pushDeviceAdminStatusToWebView()
        }
        if (pendingCallerIdStatusSyncOnResume) {
            pendingCallerIdStatusSyncOnResume = false
            pushCallerIdStatusToWebView()
        }
        val trackingId = activeOfflineCallTrackingId
        val phone = activeOfflineCallPhone
        val startedAt = activeOfflineCallStartedAt
        if (!trackingId.isNullOrBlank() && startedAt > 0L) {
            activeOfflineCallTrackingId = null
            activeOfflineCallPhone = null
            activeOfflineCallStartedAt = 0L
            val elapsedSec = ((System.currentTimeMillis() - startedAt) / 1000L).toInt().coerceAtLeast(0)
            val endedAtIso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).format(Date())
            if (::webView.isInitialized && webAppBridge.isTrustedHostActive) {
                val safeTracking = JSONObject.quote(trackingId)
                val safePhone = JSONObject.quote(phone.orEmpty())
                val safeEndedAt = JSONObject.quote(endedAtIso)
                webView.postDelayed({
                    val logInfo = queryLatestCallLogInfo(phone.orEmpty(), startedAt)
                    val autoVerified = logInfo.optBoolean("found", false)
                    val verifiedDurationSec = if (autoVerified) {
                        logInfo.optInt("durationSec", elapsedSec)
                    } else {
                        elapsedSec
                    }
                    val callPicked = if (autoVerified) {
                        logInfo.optBoolean("callPicked", verifiedDurationSec > 0)
                    } else {
                        elapsedSec >= 12
                    }
                    val callType = JSONObject.quote(logInfo.optString("callType", "UNKNOWN"))
                    webView.evaluateJavascript(
                        """
                        (function() {
                          try {
                            window.dispatchEvent(new CustomEvent('android-offline-call-returned', {
                              detail: {
                                trackingId: $safeTracking,
                                phone: $safePhone,
                                elapsedSeconds: $elapsedSec,
                                durationSec: $verifiedDurationSec,
                                callPicked: $callPicked,
                                autoLogVerified: $autoVerified,
                                callType: $callType,
                                endedAt: $safeEndedAt
                              }
                            }));
                          } catch (e) {}
                        })();
                        """.trimIndent(),
                        null
                    )
                }, 520L)
            }
        }
    }

    private fun registerNetworkObserver() {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                runOnUiThread {
                    applyOfflineAwareCacheMode()
                    if (::webView.isInitialized && webAppBridge.isTrustedHostActive) {
                        webView.evaluateJavascript("try{window.dispatchEvent(new Event('online'));}catch(e){}", null)
                    }
                    if (wasOfflineBannerShown) {
                        wasOfflineBannerShown = false
                        networkBanner.setBackgroundColor(Color.parseColor("#059669"))
                        networkBanner.text = "इंटरनेट वापस जुड़ गया है!"
                        networkBanner.postDelayed({
                            networkBanner.visibility = View.GONE
                        }, 1800L)
                        if (hasMainFrameError) {
                            hasMainFrameError = false
                            triedOfflineCacheFallback = false
                            offlineOverlay.visibility = View.GONE
                            webView.reload()
                        }
                    }
                }
            }

            override fun onLost(network: Network) {
                runOnUiThread {
                    if (!isNetworkConnected()) {
                        applyOfflineAwareCacheMode()
                        if (::webView.isInitialized && webAppBridge.isTrustedHostActive) {
                            webView.evaluateJavascript("try{window.dispatchEvent(new Event('offline'));}catch(e){}", null)
                        }
                        wasOfflineBannerShown = true
                        networkBanner.setBackgroundColor(Color.parseColor("#B45309"))
                        networkBanner.text = "ऑफ़लाइन मोड सक्रिय — सेव किया गया डेटा उपलब्ध है"
                        networkBanner.visibility = View.VISIBLE
                    }
                }
            }
        }
        networkCallback = callback
        try {
            val req = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            cm.registerNetworkCallback(req, callback)
        } catch (_: Exception) {}
    }

    private fun unregisterNetworkObserver() {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        val cb = networkCallback ?: return
        try {
            cm.unregisterNetworkCallback(cb)
        } catch (_: Exception) {}
        networkCallback = null
    }

    private fun applyOfflineAwareCacheMode(forceCacheOnly: Boolean = false) {
        val mode = when {
            forceCacheOnly -> WebSettings.LOAD_CACHE_ONLY
            isNetworkConnected() -> WebSettings.LOAD_DEFAULT
            else -> WebSettings.LOAD_CACHE_ELSE_NETWORK
        }
        if (::webView.isInitialized) {
            try {
                webView.settings.cacheMode = mode
            } catch (_: Exception) {}
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                val swSettings = ServiceWorkerController.getInstance().serviceWorkerWebSettings
                swSettings.cacheMode = mode
                swSettings.allowContentAccess = true
            } catch (_: Exception) {}
        }
    }

    private fun isNetworkConnected(): Boolean {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val url = resolveLaunchUrl(intent)
        if (url != BuildConfig.APP_BASE_URL) {
            val parsed = try { Uri.parse(url) } catch (_: Exception) { null }
            val callId = parsed?.getQueryParameter("callId")?.trim().orEmpty()
            val callAction = parsed?.getQueryParameter("callAction")?.trim().orEmpty()
            val incomingParentPhone = parsed?.getQueryParameter("incomingParentPhone")?.trim().orEmpty()
            val incomingParentCall = parsed?.getQueryParameter("incomingParentCall")?.trim().orEmpty()
            val isPostCall = parsed?.getQueryParameter("postCall")?.trim() == "1"
            val openWalkie = parsed?.getQueryParameter("openWalkie")?.trim() == "1"
            val openUpiProof = parsed?.getQueryParameter("openUpiProof")?.trim().orEmpty()
            val isMissedSchoolCall = parsed?.getQueryParameter("missedSchoolCall")?.trim() == "1"
            val basePrefix = BuildConfig.APP_BASE_URL.trimEnd('/')
            val isWebLoaded =
                ::webView.isInitialized &&
                webAppBridge.isTrustedHostActive &&
                webView.progress == 100 &&
                webView.url?.startsWith(basePrefix) == true

            if (openUpiProof.isNotEmpty() && isWebLoaded) {
                val safeProofId = JSONObject.quote(openUpiProof)
                webView.post {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('open-upi-proof', { detail: { proofId: $safeProofId } }));",
                        null
                    )
                }
            } else if (openWalkie && isWebLoaded) {
                webView.post {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('android-open-walkie'));",
                        null
                    )
                }
            } else if (isMissedSchoolCall && isWebLoaded) {
                pushMissedSchoolCallToWebView("", openModal = true)
            } else if (incomingParentPhone.isNotEmpty() && incomingParentCall == "1" && isWebLoaded) {
                val matchJson = AppPrefs.findCallerEntry(applicationContext, incomingParentPhone)
                    ?.toJson(postCall = isPostCall)
                    ?.toString()
                    ?: JSONObject().apply {
                        put("phone", incomingParentPhone)
                        put("postCall", isPostCall)
                    }.toString()
                pushIncomingParentCallToWebView(matchJson)
            } else if (callId.isNotEmpty() && isWebLoaded) {
                val payloadJson = JSONObject().apply {
                    put("callId", callId)
                    put("callAction", callAction)
                    put("url", url)
                }.toString()
                webView.post {
                    webView.evaluateJavascript(
                        """
                        (function() {
                          try {
                            window.dispatchEvent(new CustomEvent('android-incoming-call-action', { detail: $payloadJson }));
                          } catch (e) {}
                        })();
                        """.trimIndent(),
                        null
                    )
                }
            } else if (isWebLoaded) {
                val payloadJson = JSONObject().apply {
                    put("url", url)
                    put("schoolTab", parsed?.getQueryParameter("schoolTab")?.trim().orEmpty())
                    put("tab", parsed?.getQueryParameter("tab")?.trim().orEmpty())
                    put("subTab", parsed?.getQueryParameter("subTab")?.trim().orEmpty())
                    put("studentId", parsed?.getQueryParameter("studentId")?.trim().orEmpty())
                    put("schoolId", parsed?.getQueryParameter("schoolId")?.trim().orEmpty())
                    put("classId", parsed?.getQueryParameter("classId")?.trim().orEmpty())
                    put("teacherId", parsed?.getQueryParameter("teacherId")?.trim().orEmpty())
                    put("threadType", parsed?.getQueryParameter("threadType")?.trim().orEmpty())
                    put("notifType", parsed?.getQueryParameter("notifType")?.trim().orEmpty())
                    put("title", parsed?.getQueryParameter("speakTitle")?.trim().orEmpty())
                    put("body", parsed?.getQueryParameter("speakBody")?.trim().orEmpty())
                    put("id", parsed?.getQueryParameter("speakId")?.trim().orEmpty())
                }.toString()
                webView.post {
                    webView.evaluateJavascript(
                        """
                        (function() {
                          try {
                            window.dispatchEvent(new CustomEvent('android-push-navigate', { detail: $payloadJson }));
                          } catch (e) {}
                        })();
                        """.trimIndent(),
                        null
                    )
                }
            } else {
                webView.loadUrl(url)
            }
        }
    }

    private fun resolveLaunchUrl(launchIntent: Intent?): String {
        val extraUrl = launchIntent?.getStringExtra(NotificationHelper.EXTRA_TARGET_URL)
        if (!extraUrl.isNullOrBlank()) {
            return NotificationHelper.sanitizeAppUrl(extraUrl)
        }
        val dataUri = launchIntent?.data?.toString()
        if (!dataUri.isNullOrBlank()) {
            return NotificationHelper.sanitizeAppUrl(dataUri)
        }
        val defaultSchool = BuildConfig.DEFAULT_SCHOOL_CODE.trim()
        if (defaultSchool.isNotEmpty()) {
            val sep = if (BuildConfig.APP_BASE_URL.contains("?")) "&" else "?"
            return "${BuildConfig.APP_BASE_URL}${sep}school=${Uri.encode(defaultSchool)}"
        }
        return BuildConfig.APP_BASE_URL
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.allowFileAccess = false
        settings.allowContentAccess = true
        settings.allowFileAccessFromFileURLs = false
        settings.allowUniversalAccessFromFileURLs = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        applyOfflineAwareCacheMode()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.safeBrowsingEnabled = true
        }

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        webView.addJavascriptInterface(webAppBridge, "LifeMakerAndroid")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase(Locale.US) ?: return false
                val host = uri.host?.lowercase(Locale.US) ?: ""

                val path = uri.path ?: ""
                val wantsChrome =
                    path.startsWith("/api/print-document") ||
                    uri.getQueryParameter("openInChrome") == "1"

                if ((scheme == "https" || scheme == "http") && !wantsChrome && trustedInternalHosts.any { host == it || host.endsWith(".$it") }) {
                    webAppBridge.isTrustedHostActive = isTrustedAppHost(host)
                    return false
                }

                if (wantsChrome) {
                    openUrlInChromeBrowser(uri.toString())
                    return true
                }

                // Handle Android intent:// URIs safely
                if (scheme == "intent") {
                    return try {
                        val intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
                        if (intent.resolveActivity(packageManager) != null) {
                            startActivity(intent)
                        } else {
                            val fallbackUrl = intent.getStringExtra("browser_fallback_url")
                            if (!fallbackUrl.isNullOrBlank()) {
                                view?.loadUrl(fallbackUrl)
                            }
                        }
                        true
                    } catch (_: Exception) {
                        true
                    }
                }

                // External URLs (upi:, phonepe:, tez:, paytmmp:, tel:, mailto:, WhatsApp, external websites) open safely via OS Intent
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    })
                    true
                } catch (_: Exception) {
                    true
                }
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                val parsedHost = try { Uri.parse(url).host?.lowercase(Locale.US) } catch (_: Exception) { null }
                webAppBridge.isTrustedHostActive = isTrustedAppHost(parsedHost)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                swipeRefresh.isRefreshing = false
                if (!hasMainFrameError) {
                    triedOfflineCacheFallback = false
                    offlineOverlay.visibility = View.GONE
                    hideSplashSmoothly()
                    if (!isNetworkConnected()) {
                        networkBanner.postDelayed({
                            if (!isFinishing && !isDestroyed && !isNetworkConnected() && !hasMainFrameError) {
                                networkBanner.text = "ऑफ़लाइन मोड — ऐप कैश से चल रहा है"
                            }
                        }, 1200L)
                    }
                }
                if (webAppBridge.isTrustedHostActive) {
                    view?.evaluateJavascript(
                        """
                        (function() {
                          if (!window.__lmNativeBridgePatched && window.LifeMakerAndroid) {
                            window.__lmNativeBridgePatched = true;
                            if (typeof window.LifeMakerAndroid.printCurrentPageWithOptions === 'function') {
                              window.print = function() {
                                window.LifeMakerAndroid.printCurrentPageWithOptions(
                                  window.__lmNextPrintOrientation || 'portrait',
                                  window.__lmNextPrintTitle || document.title || ''
                                );
                              };
                            } else if (typeof window.LifeMakerAndroid.printCurrentPage === 'function') {
                              window.print = function() { window.LifeMakerAndroid.printCurrentPage(); };
                            }
                            if (!navigator.share && typeof window.LifeMakerAndroid.shareText === 'function') {
                              navigator.share = function(data) {
                                window.LifeMakerAndroid.shareText((data && data.title) || 'SCHOOL+', (data && data.text) || '', (data && data.url) || window.location.href);
                                return Promise.resolve();
                              };
                            }
                          }
                        })();
                        """.trimIndent(),
                        null
                    )
                    val token = AppPrefs.getFcmToken(applicationContext)
                    if (token.isNotEmpty()) {
                        pushFcmTokenToWebView(token)
                    }
                    syncCurrentBatteryToWebView()
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    if (!isNetworkConnected() && !triedOfflineCacheFallback) {
                        triedOfflineCacheFallback = true
                        hasMainFrameError = false
                        applyOfflineAwareCacheMode(forceCacheOnly = true)
                        val fallbackCacheUrl = BuildConfig.APP_BASE_URL.ifBlank { lastRequestedMainUrl }
                        if (fallbackCacheUrl.isNotBlank()) {
                            view?.post {
                                view.loadUrl(fallbackCacheUrl)
                            }
                            return
                        }
                    }
                    hasMainFrameError = true
                    swipeRefresh.isRefreshing = false
                    splashOverlay.visibility = View.GONE
                    nativeBootVideoContainer.visibility = View.GONE
                    isNativeBootVideoShowing = false
                    offlineOverlay.visibility = View.VISIBLE
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun getDefaultVideoPoster(): Bitmap {
                return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).apply {
                    eraseColor(android.graphics.Color.BLACK)
                }
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val originHost = request.origin?.host?.lowercase(Locale.US) ?: ""
                if (!isTrustedAppHost(originHost)) {
                    request.deny()
                    return
                }

                val neededPermissions = mutableListOf<String>()
                val alreadyGrantedResources = mutableListOf<String>()

                for (res in request.resources) {
                    when (res) {
                        PermissionRequest.RESOURCE_VIDEO_CAPTURE -> {
                            if (hasPermission(Manifest.permission.CAMERA)) {
                                alreadyGrantedResources.add(res)
                            } else {
                                neededPermissions.add(Manifest.permission.CAMERA)
                            }
                        }
                        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                            if (hasPermission(Manifest.permission.RECORD_AUDIO)) {
                                alreadyGrantedResources.add(res)
                            } else {
                                neededPermissions.add(Manifest.permission.RECORD_AUDIO)
                            }
                        }
                    }
                }

                if (neededPermissions.isEmpty()) {
                    if (alreadyGrantedResources.isNotEmpty()) {
                        request.grant(alreadyGrantedResources.toTypedArray())
                    } else {
                        request.deny()
                    }
                } else {
                    pendingWebPermissionRequest = request
                    runtimePermissionLauncher.launch(neededPermissions.toTypedArray())
                }
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                val host = try { Uri.parse(origin).host?.lowercase(Locale.US) } catch (_: Exception) { null }
                callback?.invoke(origin, isTrustedAppHost(host), false)
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback

                val acceptTypes = fileChooserParams?.acceptTypes?.joinToString(",").orEmpty()
                val wantsImages = acceptTypes.isBlank() || acceptTypes.contains("image")

                var cameraIntent: Intent? = null
                if (wantsImages && hasPermission(Manifest.permission.CAMERA)) {
                    try {
                        val photoFile = createTempImageFile()
                        val photoUri = FileProvider.getUriForFile(
                            this@MainActivity,
                            "$packageName.fileprovider",
                            photoFile
                        )
                        pendingCameraPhotoUri = photoUri
                        cameraIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                            putExtra(MediaStore.EXTRA_OUTPUT, photoUri)
                        }
                    } catch (_: Exception) {
                        pendingCameraPhotoUri = null
                    }
                }

                val contentIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = if (wantsImages) "image/*" else "*/*"
                    if (fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                }

                val chooser = Intent(Intent.ACTION_CHOOSER).apply {
                    putExtra(Intent.EXTRA_INTENT, contentIntent)
                    putExtra(Intent.EXTRA_TITLE, "फ़ाइल या फोटो चुनें")
                    if (cameraIntent != null) {
                        putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cameraIntent))
                    }
                }

                return try {
                    fileChooserLauncher.launch(chooser)
                    true
                } catch (_: Exception) {
                    fileUploadCallback = null
                    false
                }
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                val guessName = URLUtil.guessFileName(url, contentDisposition, mimeType)
                val safeNameJson = JSONObject.quote(guessName)
                val safeUrlJson = JSONObject.quote(url)
                val safeMimeJson = JSONObject.quote(mimeType ?: "application/octet-stream")
                val script = """
                    (function() {
                      fetch($safeUrlJson).then(function(r) { return r.blob(); }).then(function(b) {
                        var fr = new FileReader();
                        fr.onloadend = function() {
                          if (window.LifeMakerAndroid && fr.result) {
                            window.LifeMakerAndroid.saveBase64Download(fr.result, $safeNameJson, b.type || $safeMimeJson);
                          }
                        };
                        fr.readAsDataURL(b);
                      }).catch(function(){});
                    })();
                """.trimIndent()
                webView.evaluateJavascript(script, null)
                return@setDownloadListener
            }

            try {
                val parsed = Uri.parse(url)
                if (parsed.scheme != "https" && parsed.scheme != "http") return@setDownloadListener
                val lowerUrl = url.lowercase(Locale.US)
                val isApkRequest =
                    lowerUrl.contains("/api/school-apk") ||
                    lowerUrl.endsWith(".apk") ||
                    contentDisposition?.contains(".apk", ignoreCase = true) == true ||
                    mimeType.equals("application/vnd.android.package-archive", ignoreCase = true)

                if (lowerUrl.contains("/api/school-apk")) {
                    openUrlInChromeBrowser(url)
                    return@setDownloadListener
                }

                var fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
                if (isApkRequest && !fileName.endsWith(".apk", ignoreCase = true)) {
                    fileName = fileName.substringBeforeLast('.', fileName).ifBlank { "SCHOOL-App" } + ".apk"
                }
                val resolvedMime = if (isApkRequest) {
                    "application/vnd.android.package-archive"
                } else {
                    mimeType
                }
                val req = DownloadManager.Request(parsed).apply {
                    if (!resolvedMime.isNullOrBlank()) setMimeType(resolvedMime)
                    addRequestHeader("User-Agent", userAgent)
                    val parsedHost = parsed.host?.lowercase(Locale.US)
                    if (isTrustedAppHost(parsedHost)) {
                        val cookies = CookieManager.getInstance().getCookie(url)
                        if (!cookies.isNullOrEmpty()) addRequestHeader("Cookie", cookies)
                    }
                    setTitle(fileName)
                    setDescription("SCHOOL+ Download")
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                }
                val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                dm.enqueue(req)
                Toast.makeText(this, "Downloading: $fileName", Toast.LENGTH_SHORT).show()
            } catch (_: Exception) {
                openUrlInChromeBrowser(url)
            }
        }
    }

    fun performNativeHaptic(kind: String) {
        try {
            val code = when (kind.lowercase(Locale.US)) {
                "error", "long" -> HapticFeedbackConstants.LONG_PRESS
                "success" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    HapticFeedbackConstants.CONFIRM
                } else {
                    HapticFeedbackConstants.VIRTUAL_KEY
                }
                else -> HapticFeedbackConstants.VIRTUAL_KEY
            }
            webView.performHapticFeedback(code)
        } catch (_: Exception) {}
    }

    fun shareNativeContent(title: String, text: String, url: String) {
        try {
            val body = listOf(text.trim(), url.trim()).filter { it.isNotEmpty() }.joinToString("\n")
            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                if (title.isNotBlank()) putExtra(Intent.EXTRA_SUBJECT, title)
                putExtra(Intent.EXTRA_TEXT, body.ifEmpty { BuildConfig.APP_BASE_URL })
            }
            startActivity(Intent.createChooser(shareIntent, "Share via"))
        } catch (_: Exception) {}
    }

    fun isIgnoringBatteryOptimizations(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
        return try {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
            pm?.isIgnoringBatteryOptimizations(packageName) == true
        } catch (_: Exception) {
            false
        }
    }

    @SuppressLint("BatteryLife")
    fun requestBatteryOptimizationExemption() {
        try {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && pm?.isIgnoringBatteryOptimizations(packageName) == false) {
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:$packageName")
                }
                startActivity(intent)
                return
            }
        } catch (_: Exception) {}
        try {
            val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:$packageName")
            }
            startActivity(fallback)
        } catch (_: Exception) {}
    }

    fun launchBiometricPrompt(title: String, safeCallbackName: String) {
        val manager = BiometricManager.from(this)
        val canAuth = manager.canAuthenticate(
            BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        )
        if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) {
            deliverBiometricResult(safeCallbackName, false)
            return
        }

        val executor = ContextCompat.getMainExecutor(this)
        val prompt = BiometricPrompt(this, executor, object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                super.onAuthenticationSucceeded(result)
                performNativeHaptic("success")
                deliverBiometricResult(safeCallbackName, true)
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                super.onAuthenticationError(errorCode, errString)
                deliverBiometricResult(safeCallbackName, false)
            }

            override fun onAuthenticationFailed() {
                super.onAuthenticationFailed()
                performNativeHaptic("error")
            }
        })

        val promptInfo = BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle("Verify Fingerprint / Face / Screen Lock")
            .setAllowedAuthenticators(
                BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL
            )
            .build()

        prompt.authenticate(promptInfo)
    }

    private fun deliverBiometricResult(safeCallbackName: String, success: Boolean) {
        webView.post {
            webView.evaluateJavascript(
                "if (typeof window.$safeCallbackName === 'function') { window.$safeCallbackName($success); }",
                null
            )
        }
    }

    fun openUrlInChromeBrowser(rawUrl: String) {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) return
        val resolved = if (trimmed.startsWith("/")) {
            "${BuildConfig.APP_BASE_URL.trimEnd('/')}$trimmed"
        } else {
            trimmed
        }
        val uri = try { Uri.parse(resolved) } catch (_: Exception) { return }
        val scheme = uri.scheme?.lowercase(Locale.US) ?: ""
        if (scheme != "https" && scheme != "http") return
        try {
            val chromeIntent = Intent(Intent.ACTION_VIEW, uri).apply {
                setPackage("com.android.chrome")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(chromeIntent)
            return
        } catch (_: Exception) {}

        try {
            // Avoid autoVerify App Link looping back into MainActivity by picking an external browser package
            val baseIntent = Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com")).apply {
                addCategory(Intent.CATEGORY_BROWSABLE)
            }
            val candidates = packageManager.queryIntentActivities(baseIntent, PackageManager.MATCH_DEFAULT_ONLY)
            val externalBrowser = candidates.firstOrNull { info ->
                val pkg = info.activityInfo?.packageName
                !pkg.isNullOrBlank() && pkg != packageName
            }?.activityInfo?.packageName

            if (!externalBrowser.isNullOrBlank()) {
                startActivity(Intent(Intent.ACTION_VIEW, uri).apply {
                    setPackage(externalBrowser)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                })
                return
            }
        } catch (_: Exception) {}

        Toast.makeText(this, "Chrome / Browser unavailable", Toast.LENGTH_SHORT).show()
    }

    fun printWebView(orientation: String? = null, customJobName: String? = null) {
        try {
            if (isFinishing || isDestroyed) return
            val printManager = getSystemService(Context.PRINT_SERVICE) as? PrintManager
            if (printManager == null) {
                Toast.makeText(this, "Print service unavailable on this device", Toast.LENGTH_SHORT).show()
                return
            }
            val jobName = customJobName?.trim()?.takeIf { it.isNotEmpty() }
                ?: "${getString(R.string.app_name)} Document"
            try {
                webView.setBackgroundColor(android.graphics.Color.WHITE)
            } catch (_: Exception) {}
            val adapter = webView.createPrintDocumentAdapter(jobName)
            val isLandscape = orientation?.equals("landscape", ignoreCase = true) == true
            val mediaSize = if (isLandscape) {
                PrintAttributes.MediaSize.ISO_A4.asLandscape()
            } else {
                PrintAttributes.MediaSize.ISO_A4.asPortrait()
            }
            val attrs = PrintAttributes.Builder()
                .setMediaSize(mediaSize)
                .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                .build()
            printManager.print(jobName, adapter, attrs)
        } catch (_: Exception) {
            Toast.makeText(this, "Print start nahi ho paya — dubara try karein", Toast.LENGTH_SHORT).show()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    fun printHtmlDocument(
        htmlContent: String?,
        orientation: String? = null,
        customJobName: String? = null
    ) {
        val rawHtml = htmlContent?.trim().orEmpty()
        if (rawHtml.isEmpty()) {
            printWebView(orientation, customJobName)
            return
        }
        try {
            if (isFinishing || isDestroyed) return
            val printManager = getSystemService(Context.PRINT_SERVICE) as? PrintManager
            if (printManager == null) {
                Toast.makeText(this, "Print service unavailable on this device", Toast.LENGTH_SHORT).show()
                return
            }

            try {
                activePrintWebView?.stopLoading()
                activePrintWebView?.destroy()
            } catch (_: Exception) {}
            activePrintWebView = null

            val isLandscape = orientation?.equals("landscape", ignoreCase = true) == true
            val desktopWidthPx = if (isLandscape) 1160 else 860
            val desktopHeightPx = if (isLandscape) 860 else 1160
            val jobName = customJobName?.trim()?.takeIf { it.isNotEmpty() }
                ?: "${getString(R.string.app_name)} Document"

            val printWv = WebView(this)
            activePrintWebView = printWv
            printWv.setBackgroundColor(android.graphics.Color.WHITE)
            printWv.settings.apply {
                javaScriptEnabled = false
                domStorageEnabled = true
                useWideViewPort = true
                loadWithOverviewMode = false
                defaultTextEncodingName = "UTF-8"
                allowFileAccess = false
                allowContentAccess = false
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    try {
                        @Suppress("DEPRECATION")
                        setForceDark(WebSettings.FORCE_DARK_OFF)
                    } catch (_: Exception) {}
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    try {
                        setAlgorithmicDarkeningAllowed(false)
                    } catch (_: Exception) {}
                }
            }
            printWv.measure(
                View.MeasureSpec.makeMeasureSpec(desktopWidthPx, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(desktopHeightPx, View.MeasureSpec.EXACTLY)
            )
            printWv.layout(0, 0, desktopWidthPx, desktopHeightPx)

            var printStarted = false
            val triggerPrintManager = {
                if (!printStarted && !isFinishing && !isDestroyed && activePrintWebView === printWv) {
                    printStarted = true
                    try {
                        val mediaSize = if (isLandscape) {
                            PrintAttributes.MediaSize.ISO_A4.asLandscape()
                        } else {
                            PrintAttributes.MediaSize.ISO_A4.asPortrait()
                        }
                        val attrs = PrintAttributes.Builder()
                            .setMediaSize(mediaSize)
                            .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                            .build()
                        val adapter = printWv.createPrintDocumentAdapter(jobName)
                        printManager.print(jobName, adapter, attrs)
                    } catch (_: Exception) {
                        printWebView(orientation, customJobName)
                    }
                }
            }

            printWv.webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    printWv.postDelayed({ triggerPrintManager() }, 250L)
                }
            }

            val baseUrl = BuildConfig.APP_BASE_URL.ifBlank { "https://lmps27.vercel.app/" }
            printWv.loadDataWithBaseURL(baseUrl, rawHtml, "text/html", "UTF-8", null)
            printWv.postDelayed({ triggerPrintManager() }, 1800L)
        } catch (_: Exception) {
            printWebView(orientation, customJobName)
        }
    }

    private fun requestWebViewFirebaseAuthTokenRefresh(force: Boolean = true) {
        if (!::webView.isInitialized || !webAppBridge.isTrustedHostActive) return
        val forceArg = if (force) "true" else "false"
        webView.post {
            try {
                webView.evaluateJavascript(
                    "if (typeof window.__lmRefreshFirebaseIdToken === 'function') { window.__lmRefreshFirebaseIdToken($forceArg); }",
                    null
                )
            } catch (_: Exception) {}
        }
    }

    private fun pushFcmTokenToWebView(token: String) {
        if (token.isBlank()) return
        val quoted = JSONObject.quote(token)
        webView.post {
            webView.evaluateJavascript(
                "if (typeof window.__onLifeMakerNativeFcmToken === 'function') { window.__onLifeMakerNativeFcmToken($quoted); }",
                null
            )
        }
    }

    private fun fetchAndRegisterFcmTokenIfConfigured() {
        if (!BuildConfig.HAS_GOOGLE_SERVICES) return
        try {
            if (FirebaseApp.getApps(this).isEmpty()) return
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                if (!token.isNullOrBlank()) {
                    AppPrefs.setFcmToken(applicationContext, token)
                    LifeMakerMessagingService.syncStoredTokenIfReady(applicationContext, token)
                    pushFcmTokenToWebView(token)
                }
            }
        } catch (_: Exception) {}
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (!hasPermission(Manifest.permission.POST_NOTIFICATIONS)) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    fun hasOfflineCallPermission(): Boolean =
        hasPermission(Manifest.permission.CALL_PHONE)

    fun hasAutoCallLogPermission(): Boolean =
        hasPermission(Manifest.permission.READ_CALL_LOG)

    fun requestAutoCallLogPermission() {
        if (hasAutoCallLogPermission()) {
            if (::webView.isInitialized && webAppBridge.isTrustedHostActive) {
                webView.post {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('android-call-log-permission', { detail: { granted: true } }));",
                        null
                    )
                }
            }
            return
        }
        try {
            callLogPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.READ_CALL_LOG,
                    Manifest.permission.READ_PHONE_STATE
                )
            )
        } catch (_: Exception) {}
    }

    fun queryLatestCallLogInfo(rawPhone: String, sinceMs: Long): JSONObject {
        val result = JSONObject().apply { put("found", false) }
        if (!hasAutoCallLogPermission()) return result
        val targetDigits = rawPhone.filter { it.isDigit() }
        if (targetDigits.length < 5) return result
        val targetLast10 = if (targetDigits.length > 10) targetDigits.takeLast(10) else targetDigits
        val minDateMs = (sinceMs - 15_000L).coerceAtLeast(0L)

        try {
            val projection = arrayOf(
                CallLog.Calls.NUMBER,
                CallLog.Calls.DURATION,
                CallLog.Calls.DATE,
                CallLog.Calls.TYPE
            )
            val selection = "${CallLog.Calls.DATE} >= ?"
            val selectionArgs = arrayOf(minDateMs.toString())
            val sortOrder = "${CallLog.Calls.DATE} DESC"

            contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                projection,
                selection,
                selectionArgs,
                sortOrder
            )?.use { cursor ->
                val idxNumber = cursor.getColumnIndex(CallLog.Calls.NUMBER)
                val idxDuration = cursor.getColumnIndex(CallLog.Calls.DURATION)
                val idxDate = cursor.getColumnIndex(CallLog.Calls.DATE)
                val idxType = cursor.getColumnIndex(CallLog.Calls.TYPE)

                var checked = 0
                while (cursor.moveToNext() && checked < 25) {
                    checked++
                    val numStr = if (idxNumber >= 0) cursor.getString(idxNumber).orEmpty() else ""
                    val numDigits = numStr.filter { it.isDigit() }
                    val numLast10 = if (numDigits.length > 10) numDigits.takeLast(10) else numDigits
                    if (numLast10.isNotEmpty() && (numLast10 == targetLast10 || numDigits.endsWith(targetLast10) || targetLast10.endsWith(numLast10))) {
                        val dur = if (idxDuration >= 0) cursor.getInt(idxDuration).coerceAtLeast(0) else 0
                        val dt = if (idxDate >= 0) cursor.getLong(idxDate) else 0L
                        val cType = if (idxType >= 0) cursor.getInt(idxType) else CallLog.Calls.OUTGOING_TYPE
                        val typeLabel = when (cType) {
                            CallLog.Calls.OUTGOING_TYPE -> "OUTGOING"
                            CallLog.Calls.INCOMING_TYPE -> "INCOMING"
                            CallLog.Calls.MISSED_TYPE -> "MISSED"
                            CallLog.Calls.REJECTED_TYPE -> "REJECTED"
                            else -> "OTHER"
                        }
                        result.put("found", true)
                        result.put("durationSec", dur)
                        result.put("callPicked", dur > 0)
                        result.put("callDateMs", dt)
                        result.put("callType", typeLabel)
                        return result
                    }
                }
            }
        } catch (_: Exception) {}
        return result
    }

    fun queryMatchedSchoolCallLogs(sinceMs: Long, limitCount: Int = 80): JSONArray {
        val merged = JSONArray()
        val seenKeys = mutableListOf<Pair<String, Long>>()

        fun isDuplicate(phone: String, dateMs: Long): Boolean =
            seenKeys.any { (p, t) -> p == phone && kotlin.math.abs(t - dateMs) < 12_000L }

        if (hasAutoCallLogPermission()) {
            try {
                val projection = arrayOf(
                    CallLog.Calls.NUMBER,
                    CallLog.Calls.DURATION,
                    CallLog.Calls.DATE,
                    CallLog.Calls.TYPE
                )
                val effectiveSince = if (sinceMs > 0L) sinceMs else (System.currentTimeMillis() - 7L * 24L * 60L * 60L * 1000L)
                contentResolver.query(
                    CallLog.Calls.CONTENT_URI,
                    projection,
                    "${CallLog.Calls.DATE} >= ?",
                    arrayOf(effectiveSince.toString()),
                    "${CallLog.Calls.DATE} DESC"
                )?.use { cursor ->
                    val idxNum = cursor.getColumnIndex(CallLog.Calls.NUMBER)
                    val idxDur = cursor.getColumnIndex(CallLog.Calls.DURATION)
                    val idxDate = cursor.getColumnIndex(CallLog.Calls.DATE)
                    val idxType = cursor.getColumnIndex(CallLog.Calls.TYPE)

                    var scanned = 0
                    while (cursor.moveToNext() && scanned < 250 && merged.length() < limitCount) {
                        scanned++
                        val rawNum = if (idxNum >= 0) cursor.getString(idxNum).orEmpty() else ""
                        val match = AppPrefs.findCallerEntry(applicationContext, rawNum) ?: continue
                        if (!match.kind.equals("PARENT", true) && !match.kind.equals("ENQUIRY", true)) continue

                        val dur = if (idxDur >= 0) cursor.getInt(idxDur).coerceAtLeast(0) else 0
                        val dt = if (idxDate >= 0) cursor.getLong(idxDate) else 0L
                        if (dt <= 0L || isDuplicate(match.last10, dt)) continue

                        val cType = if (idxType >= 0) cursor.getInt(idxType) else CallLog.Calls.INCOMING_TYPE
                        val typeLabel = when (cType) {
                            CallLog.Calls.OUTGOING_TYPE -> "OUTGOING"
                            CallLog.Calls.INCOMING_TYPE -> "INCOMING"
                            CallLog.Calls.MISSED_TYPE -> "MISSED"
                            CallLog.Calls.REJECTED_TYPE -> "REJECTED"
                            else -> "INCOMING"
                        }
                        val dir = if (cType == CallLog.Calls.OUTGOING_TYPE) "OUTGOING" else "INCOMING"

                        seenKeys.add(match.last10 to dt)
                        merged.put(JSONObject().apply {
                            put("phone", match.last10)
                            put("direction", dir)
                            put("callType", typeLabel)
                            put("durationSec", dur)
                            put("callDateMs", dt)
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
                        })
                    }
                }
            } catch (_: Exception) {}
        }

        // Also include locally tracked matched calls (works even when CallLog permission isn't granted)
        try {
            val localArr = AppPrefs.getRecentMatchedSimCalls(applicationContext, sinceMs)
            for (i in 0 until localArr.length()) {
                if (merged.length() >= limitCount) break
                val item = localArr.optJSONObject(i) ?: continue
                val p = item.optString("phone", "")
                val dt = item.optLong("callDateMs", 0L)
                if (p.isNotEmpty() && dt > 0L && !isDuplicate(p, dt)) {
                    seenKeys.add(p to dt)
                    merged.put(item)
                }
            }
        } catch (_: Exception) {}

        return merged
    }

    fun launchOfflinePhoneCall(rawPhone: String, trackingId: String) {
        val cleaned = rawPhone.replace(Regex("[^+0-9]"), "")
        val digitCount = cleaned.count { it.isDigit() }
        if (digitCount < 5) {
            Toast.makeText(this, "Sahi mobile number uplabdh nahi hai", Toast.LENGTH_SHORT).show()
            return
        }
        if (hasPermission(Manifest.permission.CALL_PHONE)) {
            dispatchOfflinePhoneIntent(cleaned, trackingId, useDirectCall = true)
        } else {
            pendingCallPermissionPhone = cleaned
            pendingCallPermissionTrackingId = trackingId
            try {
                callPermissionLauncher.launch(Manifest.permission.CALL_PHONE)
            } catch (_: Exception) {
                pendingCallPermissionPhone = null
                pendingCallPermissionTrackingId = null
                dispatchOfflinePhoneIntent(cleaned, trackingId, useDirectCall = false)
            }
        }
    }

    private fun dispatchOfflinePhoneIntent(cleanPhone: String, trackingId: String, useDirectCall: Boolean) {
        val telUri = Uri.parse("tel:$cleanPhone")
        activeOfflineCallTrackingId = trackingId
        activeOfflineCallPhone = cleanPhone
        activeOfflineCallStartedAt = System.currentTimeMillis()
        try {
            val action = if (useDirectCall && hasPermission(Manifest.permission.CALL_PHONE)) {
                Intent.ACTION_CALL
            } else {
                Intent.ACTION_DIAL
            }
            startActivity(Intent(action, telUri).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            })
        } catch (_: Exception) {
            try {
                startActivity(Intent(Intent.ACTION_DIAL, telUri).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                })
            } catch (_: Exception) {
                activeOfflineCallTrackingId = null
                activeOfflineCallPhone = null
                activeOfflineCallStartedAt = 0L
                Toast.makeText(this, "Phone dialer available nahi hai", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun getDevicePolicyManager(): DevicePolicyManager? =
        getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager

    private fun getDeviceAdminComponent(): ComponentName =
        ComponentName(this, SchoolDeviceAdminReceiver::class.java)

    fun isDeviceAdminActive(): Boolean {
        return try {
            getDevicePolicyManager()?.isAdminActive(getDeviceAdminComponent()) == true
        } catch (_: Exception) {
            false
        }
    }

    fun isDeviceOwnerApp(): Boolean {
        return try {
            getDevicePolicyManager()?.isDeviceOwnerApp(packageName) == true
        } catch (_: Exception) {
            false
        }
    }

    fun isUninstallBlocked(): Boolean {
        if (!isDeviceOwnerApp()) return false
        return try {
            getDevicePolicyManager()?.isUninstallBlocked(getDeviceAdminComponent(), packageName) == true
        } catch (_: Exception) {
            false
        }
    }

    fun isAccessibilityGuardEnabled(): Boolean {
        val target = ComponentName(this, SchoolUninstallGuardAccessibilityService::class.java)
        try {
            val am = getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
            val enabledList = am?.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            if (enabledList?.any {
                    val si = it.resolveInfo?.serviceInfo
                    si != null && si.packageName == packageName && si.name == target.className
                } == true) {
                return true
            }
        } catch (_: Exception) {}
        return try {
            val settingValue = Settings.Secure.getString(
                contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ).orEmpty()
            settingValue.contains(target.flattenToString(), ignoreCase = true) ||
                settingValue.contains(target.flattenToShortString(), ignoreCase = true)
        } catch (_: Exception) {
            false
        }
    }

    fun getDeviceAdminStatusJson(): JSONObject {
        val adminComponent = getDeviceAdminComponent()
        val now = System.currentTimeMillis()
        val unlockUntilMs = AppPrefs.getGuardUnlockUntilMs(applicationContext)
        val tempUnlockRemainingSec = if (unlockUntilMs > now) ((unlockUntilMs - now) / 1000L).toInt() else 0
        return JSONObject().apply {
            put("supported", true)
            put("isAdminActive", isDeviceAdminActive())
            put("isDeviceOwner", isDeviceOwnerApp())
            put("isUninstallBlocked", isUninstallBlocked())
            put("isAccessibilityGuardEnabled", isAccessibilityGuardEnabled())
            put("isAccessibilityGuardLocked", AppPrefs.isAccessibilityGuardLocked(applicationContext))
            put("uninstallPinRequired", AppPrefs.isUninstallPinRequired(applicationContext))
            put("hasNativeAdminPin", AppPrefs.hasAdminPinHash(applicationContext))
            put("tempUnlockRemainingSec", tempUnlockRemainingSec)
            put("enabledAt", AppPrefs.getDeviceAdminEnabledAt(applicationContext))
            put("packageName", packageName)
            put("receiverComponent", adminComponent.flattenToString())
            put("shortReceiverComponent", adminComponent.flattenToShortString())
        }
    }

    fun pushDeviceAdminStatusToWebView() {
        if (!::webView.isInitialized || !webAppBridge.isTrustedHostActive) return
        val statusJson = getDeviceAdminStatusJson().toString()
        webView.post {
            webView.evaluateJavascript(
                """
                (function() {
                  try {
                    window.dispatchEvent(new CustomEvent('android-device-admin-changed', { detail: $statusJson }));
                  } catch (e) {}
                })();
                """.trimIndent(),
                null
            )
        }
    }

    fun requestDeviceAdminActivation(): Boolean {
        if (isDeviceAdminActive()) {
            pushDeviceAdminStatusToWebView()
            return true
        }
        return try {
            val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, getDeviceAdminComponent())
                putExtra(
                    DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                    "SCHOOL+ ko Device Admin banayein taaki koi bhi is app ko galti se ya bina anumati Uninstall na kar sake."
                )
            }
            deviceAdminLauncher.launch(intent)
            true
        } catch (_: Exception) {
            openDeviceAdminSettings()
            false
        }
    }

    fun openDeviceAdminSettings() {
        pendingDeviceAdminSyncOnResume = true
        try {
            val intent = Intent().apply {
                component = ComponentName("com.android.settings", "com.android.settings.DeviceAdminSettings")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
            return
        } catch (_: Exception) {}
        try {
            startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            })
            return
        } catch (_: Exception) {}
        try {
            startActivity(Intent(Settings.ACTION_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            })
        } catch (_: Exception) {
            pendingDeviceAdminSyncOnResume = false
        }
    }

    fun setUninstallBlockedByOwner(blocked: Boolean): Boolean {
        if (!isDeviceOwnerApp()) return false
        return try {
            getDevicePolicyManager()?.setUninstallBlocked(getDeviceAdminComponent(), packageName, blocked)
            pushDeviceAdminStatusToWebView()
            isUninstallBlocked() == blocked
        } catch (_: Exception) {
            false
        }
    }

    fun deactivateDeviceAdmin(): Boolean {
        return try {
            val dpm = getDevicePolicyManager() ?: return false
            val admin = getDeviceAdminComponent()
            if (isDeviceOwnerApp()) {
                try {
                    dpm.setUninstallBlocked(admin, packageName, false)
                } catch (_: Exception) {}
            }
            if (dpm.isAdminActive(admin)) {
                dpm.removeActiveAdmin(admin)
            }
            AppPrefs.setDeviceAdminEnabledAt(applicationContext, 0L)
            pushDeviceAdminStatusToWebView()
            true
        } catch (_: Exception) {
            false
        }
    }

    fun lockDeviceScreenNow(): Boolean {
        if (!isDeviceAdminActive()) return false
        return try {
            getDevicePolicyManager()?.lockNow()
            true
        } catch (_: Exception) {
            false
        }
    }

    fun openAccessibilityGuardSettings() {
        pendingDeviceAdminSyncOnResume = true
        try {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            })
            return
        } catch (_: Exception) {}
        try {
            startActivity(Intent(Settings.ACTION_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            })
        } catch (_: Exception) {
            pendingDeviceAdminSyncOnResume = false
        }
    }

    fun setAccessibilityGuardLocked(locked: Boolean): Boolean {
        val prev = AppPrefs.isAccessibilityGuardLocked(applicationContext)
        val unlockUntil = AppPrefs.getGuardUnlockUntilMs(applicationContext)
        AppPrefs.setAccessibilityGuardLocked(applicationContext, locked)
        if (locked) {
            AppPrefs.setGuardUnlockUntilMs(applicationContext, 0L)
        }
        if (prev != locked || (locked && unlockUntil > 0L)) {
            pushDeviceAdminStatusToWebView()
        }
        return true
    }

    fun setUninstallPinRequired(required: Boolean): Boolean {
        val prev = AppPrefs.isUninstallPinRequired(applicationContext)
        AppPrefs.setUninstallPinRequired(applicationContext, required)
        if (prev != required) {
            pushDeviceAdminStatusToWebView()
        }
        return true
    }

    fun isUninstallPinRequired(): Boolean =
        AppPrefs.isUninstallPinRequired(applicationContext)

    fun unlockUninstallProtectionTemporarily(seconds: Int): Boolean {
        val safeSec = seconds.coerceIn(0, 1800)
        val untilMs = if (safeSec > 0) System.currentTimeMillis() + safeSec * 1000L else 0L
        AppPrefs.setGuardUnlockUntilMs(applicationContext, untilMs)
        pushDeviceAdminStatusToWebView()
        return true
    }

    fun isCallScreeningRoleHeld(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
        return try {
            val rm = getSystemService(RoleManager::class.java)
            rm != null && rm.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING) && rm.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)
        } catch (_: Exception) {
            false
        }
    }

    fun hasCallerIdPhonePerms(): Boolean {
        val hasPhone = hasPermission(Manifest.permission.READ_PHONE_STATE)
        val hasLog = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            hasPermission(Manifest.permission.READ_CALL_LOG)
        } else {
            true
        }
        return hasPhone && hasLog
    }

    fun getCallerIdStatusJson(): JSONObject {
        val roleHeld = isCallScreeningRoleHeld()
        val phonePerms = hasCallerIdPhonePerms()
        val hasPhoneState = hasPermission(Manifest.permission.READ_PHONE_STATE)
        val isReady = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            (roleHeld && hasPhoneState) || phonePerms
        } else {
            phonePerms
        }
        return JSONObject().apply {
            put("supported", true)
            put("isRoleHeld", roleHeld)
            put("hasPhonePerms", phonePerms)
            put("hasPhoneStatePerm", hasPhoneState)
            put("hasCallLogPerm", hasAutoCallLogPermission())
            put("isReady", isReady)
            put("cachedCount", AppPrefs.getCallerDirectoryCount(applicationContext))
            put("schoolName", AppPrefs.getCallerDirectorySchoolName(applicationContext))
            put("voiceEnabled", AppPrefs.isCallerVoiceAnnounceEnabled(applicationContext))
            put("batteryUnrestricted", isIgnoringBatteryOptimizations())
            put("parentCallerEnabled", AppPrefs.isParentCallerIdEnabled(applicationContext))
            put("parentDueVoiceEnabled", AppPrefs.isParentDueVoiceEnabled(applicationContext))
            put("parentScheduleVoiceEnabled", AppPrefs.isParentScheduleVoiceEnabled(applicationContext))
            put("parentCardPopupEnabled", AppPrefs.isParentCardPopupEnabled(applicationContext))
            put("parentOverlayEnabled", AppPrefs.isParentOverlayEnabled(applicationContext))
            put("outgoingCallEnabled", AppPrefs.isOutgoingCallIdEnabled(applicationContext))
            put("autoCallLogSyncEnabled", AppPrefs.isAutoCallLogSyncEnabled(applicationContext))
            put("parentFeeAmountVoiceEnabled", AppPrefs.isParentFeeAmountVoiceEnabled(applicationContext))
            put("canDrawOverlays", ParentCallOverlayService.canDrawOverlays(applicationContext))
        }
    }

    fun requestOverlayPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || ParentCallOverlayService.canDrawOverlays(applicationContext)) {
            pushCallerIdStatusToWebView()
            return
        }
        pendingCallerIdStatusSyncOnResume = true
        try {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:$packageName")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
        } catch (_: Exception) {
            try {
                startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                })
            } catch (_: Exception) {
                pendingCallerIdStatusSyncOnResume = false
            }
        }
    }

    fun pushIncomingParentCallToWebView(payloadJson: String) {
        if (!::webView.isInitialized || !webAppBridge.isTrustedHostActive) return
        webView.post {
            webView.evaluateJavascript(
                """
                (function() {
                  try {
                    window.dispatchEvent(new CustomEvent('android-incoming-parent-call', { detail: $payloadJson }));
                  } catch (e) {}
                })();
                """.trimIndent(),
                null
            )
        }
    }

    fun pushNstaCallNativeActionToWebView(callId: String, callAction: String, url: String = "") {
        if (!::webView.isInitialized || !webAppBridge.isTrustedHostActive) return
        val payloadJson = JSONObject().apply {
            put("callId", callId)
            put("callAction", callAction)
            put("url", url)
        }.toString()
        webView.post {
            webView.evaluateJavascript(
                """
                (function() {
                  try {
                    window.dispatchEvent(new CustomEvent('android-incoming-call-action', { detail: $payloadJson }));
                  } catch (e) {}
                })();
                """.trimIndent(),
                null
            )
        }
    }

    fun pushMissedSchoolCallToWebView(payloadJson: String, openModal: Boolean = false) {
        if (!::webView.isInitialized || !webAppBridge.isTrustedHostActive) return
        val callObj = payloadJson.takeIf { it.isNotBlank() } ?: "null"
        webView.post {
            webView.evaluateJavascript(
                """
                (function() {
                  try {
                    window.dispatchEvent(new CustomEvent('android-missed-school-call', { detail: { openModal: $openModal, call: $callObj } }));
                  } catch (e) {}
                })();
                """.trimIndent(),
                null
            )
        }
    }

    fun pushCallerIdStatusToWebView() {
        if (!::webView.isInitialized || !webAppBridge.isTrustedHostActive) return
        val statusJson = getCallerIdStatusJson().toString()
        webView.post {
            webView.evaluateJavascript(
                """
                (function() {
                  try {
                    window.dispatchEvent(new CustomEvent('android-caller-id-status', { detail: $statusJson }));
                  } catch (e) {}
                })();
                """.trimIndent(),
                null
            )
        }
    }

    fun requestOfflineCallerIdPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                val rm = getSystemService(RoleManager::class.java)
                if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING) && !rm.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) {
                    val intent = rm.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING)
                    callScreeningRoleLauncher.launch(intent)
                    return
                }
            } catch (_: Exception) {}
        }
        if (!hasCallerIdPhonePerms()) {
            try {
                callLogPermissionLauncher.launch(
                    arrayOf(
                        Manifest.permission.READ_PHONE_STATE,
                        Manifest.permission.READ_CALL_LOG
                    )
                )
                return
            } catch (_: Exception) {}
        }
        pushCallerIdStatusToWebView()
    }

    fun requestLocationPermissionIfNeeded() {
        if (BusGpsForegroundService.hasLocationPermission(applicationContext)) {
            if (AppPrefs.isBusGpsActive(applicationContext)) {
                BusGpsForegroundService.startOrUpdate(applicationContext)
            }
            if (::webView.isInitialized && webAppBridge.isTrustedHostActive) {
                webView.post {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('android-location-permission', { detail: { granted: true } }));",
                        null
                    )
                }
            }
            return
        }
        try {
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
        } catch (_: Exception) {}
    }

    fun pushBusGpsLocationToWebView(payloadJson: String) {
        if (!::webView.isInitialized || !webAppBridge.isTrustedHostActive) return
        webView.post {
            webView.evaluateJavascript(
                """
                (function() {
                  try {
                    window.dispatchEvent(new CustomEvent('android-bus-gps-location', { detail: $payloadJson }));
                  } catch (e) {}
                })();
                """.trimIndent(),
                null
            )
        }
    }

    private fun hasPermission(permission: String): Boolean =
        ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

    private fun createTempImageFile(): File {
        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        return File.createTempFile("LMPS_$stamp", ".jpg", cacheDir)
    }

    private fun registerBatteryReceiver() {
        if (isBatteryReceiverRegistered) return
        try {
            val batteryFilter = IntentFilter(Intent.ACTION_BATTERY_CHANGED)
            val stickyIntent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(batteryChangedReceiver, batteryFilter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                registerReceiver(batteryChangedReceiver, batteryFilter)
            }
            isBatteryReceiverRegistered = true
            handleBatteryIntent(stickyIntent, forcePush = true)
        } catch (_: Exception) {}
    }

    private fun unregisterBatteryReceiver() {
        if (!isBatteryReceiverRegistered) return
        try {
            unregisterReceiver(batteryChangedReceiver)
        } catch (_: Exception) {}
        isBatteryReceiverRegistered = false
    }

    private fun syncCurrentBatteryToWebView() {
        try {
            val sticky = registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            if (sticky != null) {
                handleBatteryIntent(sticky, forcePush = true)
                return
            }
        } catch (_: Exception) {}
        if (lastBatteryLevel >= 0) {
            pushBatteryStatusToWebView(lastBatteryLevel, lastBatteryCharging)
        }
    }

    private fun handleBatteryIntent(intent: Intent?, forcePush: Boolean) {
        val rawLevel = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        val pct = if (rawLevel >= 0 && scale > 0) {
            ((rawLevel * 100f) / scale.toFloat()).toInt().coerceIn(0, 100)
        } else {
            val bm = getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
            bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)?.coerceIn(0, 100) ?: -1
        }
        if (pct < 0) return

        val status = intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val plugged = intent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
        val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL ||
            plugged != 0

        if (!forcePush && pct == lastBatteryLevel && isCharging == lastBatteryCharging) {
            return
        }
        lastBatteryLevel = pct
        lastBatteryCharging = isCharging
        pushBatteryStatusToWebView(pct, isCharging)
    }

    private fun pushBatteryStatusToWebView(level: Int, isCharging: Boolean) {
        if (level < 0 || !webAppBridge.isTrustedHostActive) return
        webView.post {
            webView.evaluateJavascript(
                """
                (function() {
                  window.__androidBatteryState = { level: $level, charging: $isCharging, supported: true };
                  if (typeof window.__onAndroidBatteryUpdate === 'function') {
                    window.__onAndroidBatteryUpdate($level, $isCharging);
                  }
                  try {
                    window.dispatchEvent(new CustomEvent('android-battery-update', { detail: { level: $level, charging: $isCharging } }));
                  } catch (e) {}
                })();
                """.trimIndent(),
                null
            )
        }
    }

    fun getInstalledUpiAppsJson(): String {
        return try {
            val pm = packageManager
            val probeUri = Uri.parse("upi://pay?pa=school@upi&pn=School&cu=INR")
            val probeIntent = Intent(Intent.ACTION_VIEW, probeUri)
            val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.queryIntentActivities(
                    probeIntent,
                    PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY.toLong())
                )
            } else {
                @Suppress("DEPRECATION")
                pm.queryIntentActivities(probeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            }

            val priorityOrder = listOf(
                "com.phonepe.app",
                "com.google.android.apps.nbu.paisa.user",
                "net.one97.paytm",
                "in.org.npci.upiapp",
                "in.amazon.mShop.android.shopping",
                "com.dreamplug.androidapp",
                "com.naviapp",
                "com.fampay.in",
                "money.super.payments",
                "com.whatsapp"
            )

            val seen = HashSet<String>()
            val items = mutableListOf<Pair<Int, JSONObject>>()
            for (info in resolved) {
                val actInfo = info.activityInfo ?: continue
                val pkg = actInfo.packageName?.trim().orEmpty()
                if (pkg.isEmpty() || pkg == packageName || !seen.add(pkg)) continue
                val label = try {
                    info.loadLabel(pm).toString().trim().ifBlank { pkg }
                } catch (_: Exception) {
                    pkg
                }
                val brandKey = when {
                    pkg.contains("phonepe", ignoreCase = true) -> "phonepe"
                    pkg.contains("paisa", ignoreCase = true) || label.contains("Google Pay", ignoreCase = true) || label.contains("GPay", ignoreCase = true) -> "gpay"
                    pkg.contains("paytm", ignoreCase = true) -> "paytm"
                    pkg.contains("npci.upiapp", ignoreCase = true) || label.contains("BHIM", ignoreCase = true) -> "bhim"
                    pkg.contains("amazon", ignoreCase = true) -> "amazonpay"
                    pkg.contains("dreamplug", ignoreCase = true) || label.contains("CRED", ignoreCase = true) -> "cred"
                    pkg.contains("whatsapp", ignoreCase = true) -> "whatsapp"
                    pkg.contains("navi", ignoreCase = true) -> "navi"
                    pkg.contains("fampay", ignoreCase = true) -> "fampay"
                    pkg.contains("super.payments", ignoreCase = true) -> "supermoney"
                    else -> "other"
                }
                val obj = JSONObject().apply {
                    put("packageName", pkg)
                    put("appName", label)
                    put("brandKey", brandKey)
                }
                val prio = priorityOrder.indexOf(pkg).let { if (it >= 0) it else 999 }
                items.add(prio to obj)
            }
            items.sortWith(compareBy<Pair<Int, JSONObject>> { it.first }.thenBy { it.second.optString("appName") })
            val arr = JSONArray()
            items.forEach { arr.put(it.second) }
            arr.toString()
        } catch (_: Exception) {
            "[]"
        }
    }

    fun launchDedicatedUpiApp(rawUri: String, targetPackage: String?): Boolean {
        val parsed = try { Uri.parse(rawUri) } catch (_: Exception) { null } ?: return false
        val scheme = parsed.scheme?.lowercase(Locale.US).orEmpty()
        if (scheme !in setOf("upi", "phonepe", "tez", "paytmmp", "bhim")) return false
        return try {
            val launchIntent = Intent(Intent.ACTION_VIEW, parsed).apply {
                if (!targetPackage.isNullOrBlank()) {
                    setPackage(targetPackage)
                }
            }
            if (!targetPackage.isNullOrBlank() && launchIntent.resolveActivity(packageManager) == null) {
                val fallbackIntent = Intent(Intent.ACTION_VIEW, parsed)
                val chooser = Intent.createChooser(fallbackIntent, "Pay with UPI App")
                runOnUiThread {
                    try {
                        upiPaymentLauncher.launch(chooser)
                    } catch (_: Exception) {
                        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        startActivity(chooser)
                    }
                }
                return true
            }
            runOnUiThread {
                try {
                    upiPaymentLauncher.launch(launchIntent)
                } catch (_: Exception) {
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    startActivity(launchIntent)
                }
            }
            true
        } catch (_: Exception) {
            try {
                val chooser = Intent.createChooser(
                    Intent(Intent.ACTION_VIEW, parsed),
                    "Pay with UPI App"
                )
                runOnUiThread {
                    try {
                        upiPaymentLauncher.launch(chooser)
                    } catch (_: Exception) {
                        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        startActivity(chooser)
                    }
                }
                true
            } catch (_: Exception) {
                false
            }
        }
    }

    private fun isInMultiWindowModeCompat(): Boolean {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && isInMultiWindowMode
    }

    private fun dispatchExamFocusViolation(reason: String, multiWindow: Boolean = false) {
        if (!isExamSecureModeEnabled) return
        val now = System.currentTimeMillis()
        if (reason == "overlay_or_focus_lost" && now < suppressFocusViolationUntilMs) {
            return
        }
        if (now - lastExamViolationDispatchedAt < 1200L) return
        lastExamViolationDispatchedAt = now
        if (::webView.isInitialized && webAppBridge.isTrustedHostActive) {
            val safeReason = JSONObject.quote(reason)
            webView.post {
                webView.evaluateJavascript(
                    """
                    (function() {
                      try {
                        window.dispatchEvent(new CustomEvent('android-exam-focus-violation', {
                          detail: {
                            reason: $safeReason,
                            multiWindow: $multiWindow,
                            timestamp: $now
                          }
                        }));
                      } catch (e) {}
                    })();
                    """.trimIndent(),
                    null
                )
            }
        }
    }

    private fun pushExamPinStateToWebView(pinned: Boolean) {
        if (::webView.isInitialized && webAppBridge.isTrustedHostActive) {
            webView.post {
                webView.evaluateJavascript(
                    """
                    (function() {
                      try {
                        window.dispatchEvent(new CustomEvent('android-exam-pin-state', {
                          detail: { pinned: $pinned }
                        }));
                      } catch (e) {}
                    })();
                    """.trimIndent(),
                    null
                )
            }
        }
    }

    private fun applyWindowCaptureSecurityOnUiThread() {
        val blockCapture = isExamSecureModeEnabled || isScreenCaptureBlockEnabled
        if (blockCapture) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            if (::webView.isInitialized) {
                webView.isLongClickable = false
                webView.setOnLongClickListener { isExamSecureModeEnabled || isScreenCaptureBlockEnabled }
            }
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            if (::webView.isInitialized) {
                webView.isLongClickable = true
                webView.setOnLongClickListener(null)
            }
        }
        if (isExamSecureModeEnabled) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            examFocusLossRunnable?.let { examFocusHandler.removeCallbacks(it) }
            examFocusLossRunnable = null
        }
    }

    fun setScreenCaptureBlocked(enabled: Boolean) {
        isScreenCaptureBlockEnabled = enabled
        runOnUiThread {
            applyWindowCaptureSecurityOnUiThread()
        }
    }

    fun setExamSecureMode(enabled: Boolean) {
        isExamSecureModeEnabled = enabled
        if (!enabled) {
            wasExamScreenPinned = false
            suppressFocusViolationUntilMs = 0L
        }
        runOnUiThread {
            applyWindowCaptureSecurityOnUiThread()
        }
    }

    fun isExamScreenPinned(): Boolean {
        return try {
            val am = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return false
            am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
        } catch (_: Exception) {
            false
        }
    }

    fun startExamScreenPinning(): Boolean {
        return try {
            suppressFocusViolationUntilMs = System.currentTimeMillis() + 5500L
            runOnUiThread {
                try {
                    if (isDeviceOwnerApp()) {
                        try {
                            getDevicePolicyManager()?.setLockTaskPackages(
                                getDeviceAdminComponent(),
                                arrayOf(packageName)
                            )
                        } catch (_: Exception) {}
                    }
                    if (!isExamScreenPinned()) {
                        startLockTask()
                    }
                    examFocusHandler.postDelayed({
                        val pinnedNow = isExamScreenPinned()
                        if (pinnedNow) {
                            wasExamScreenPinned = true
                        }
                        pushExamPinStateToWebView(pinnedNow)
                    }, 750L)
                } catch (_: Exception) {}
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    fun stopExamScreenPinning() {
        wasExamScreenPinned = false
        suppressFocusViolationUntilMs = 0L
        runOnUiThread {
            try {
                if (isExamScreenPinned()) {
                    stopLockTask()
                }
                pushExamPinStateToWebView(false)
            } catch (_: Exception) {}
        }
    }

    override fun onDestroy() {
        isExamSecureModeEnabled = false
        isScreenCaptureBlockEnabled = false
        wasExamScreenPinned = false
        suppressFocusViolationUntilMs = 0L
        examFocusLossRunnable?.let { examFocusHandler.removeCallbacks(it) }
        examFocusLossRunnable = null
        try {
            if (isExamScreenPinned()) {
                stopLockTask()
            }
        } catch (_: Exception) {}
        try {
            window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } catch (_: Exception) {}
        bootVideoSafetyRunnable?.let { nativeBootVideoContainer.removeCallbacks(it) }
        try {
            nativeBootVideoView.stopPlayback()
        } catch (_: Exception) {}
        unregisterBatteryReceiver()
        unregisterNetworkObserver()
        try {
            activePrintWebView?.stopLoading()
            activePrintWebView?.destroy()
        } catch (_: Exception) {}
        activePrintWebView = null
        webView.destroy()
        super.onDestroy()
    }
}
