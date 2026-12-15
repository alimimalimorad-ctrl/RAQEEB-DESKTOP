package com.raqeeb.worker

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.webkit.GeolocationPermissions
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import android.app.Activity
import androidx.core.content.ContextCompat

class MainActivity : Activity() {
    private lateinit var linkInput: EditText
    private lateinit var webView: WebView
    private lateinit var consent: CheckBox
    private lateinit var startButton: Button
    private lateinit var status: TextView
    private var pendingUrl: String? = null
    private var workerToken: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildScreen()
        if (intent?.getBooleanExtra("stop_tracking", false) == true) stopTracking()
    }

    private fun buildScreen() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 24, 24, 12)
            layoutDirection = View.LAYOUT_DIRECTION_RTL
        }
        root.addView(TextView(this).apply {
            text = "رقيب - تطبيق العامل"
            textSize = 23f
        })
        root.addView(TextView(this).apply {
            text = "الصق رابط التسجيل الذي أرسلته الإدارة، ثم أكمل التسجيل وموافقة مشاركة الموقع."
            textSize = 14f
        })

        linkInput = EditText(this).apply {
            hint = "https://raqeeb-chi.vercel.app/join.html?token=..."
            textSize = 13f
            isSingleLine = true
        }
        root.addView(linkInput, LinearLayout.LayoutParams(-1, -2))

        val openButton = Button(this).apply {
            text = "فتح رابط التسجيل"
            setOnClickListener { openRegistration() }
        }
        root.addView(openButton)

        status = TextView(this).apply {
            text = "لن تبدأ مشاركة الموقع إلا بعد موافقتك والضغط على زر البدء."
            textSize = 14f
        }
        root.addView(status)

        consent = CheckBox(this).apply {
            text = "أوافق على مشاركة موقعي أثناء العمل مع ظهور إشعار دائم، ويمكنني إيقافها في أي وقت."
            isChecked = false
        }
        consent.setOnCheckedChangeListener { _, checked ->
            startButton.isEnabled = checked && workerToken != null
        }
        root.addView(consent)

        startButton = Button(this).apply {
            text = "بدء مشاركة الموقع في الخلفية"
            isEnabled = false
            setOnClickListener { startTracking() }
        }
        root.addView(startButton)

        root.addView(Button(this).apply {
            text = "إيقاف مشاركة الموقع"
            setOnClickListener { stopTracking() }
        })

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.setGeolocationEnabled(true)
            webChromeClient = object : WebChromeClient() {
                override fun onGeolocationPermissionsShowPrompt(
                    origin: String,
                    callback: GeolocationPermissions.Callback
                ) {
                    val granted = origin == "https://raqeeb-chi.vercel.app" &&
                        (hasLocationPermission())
                    callback.invoke(origin, granted, false)
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    return captureWorkerToken(request.url)
                }
                override fun onPageFinished(view: WebView, url: String) {
                    status.text = "صفحة التسجيل مفتوحة. أكمل بياناتك وموافقة الموقع."
                }
            }
        }
        root.addView(webView, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    private fun openRegistration() {
        val raw = linkInput.text.toString().trim()
        val uri = runCatching { Uri.parse(raw) }.getOrNull()
        if (uri == null || uri.scheme != "https" || uri.host != "raqeeb-chi.vercel.app" ||
            uri.path != "/join.html" || !Regex("^[a-fA-F0-9]{64}$").matches(uri.getQueryParameter("token").orEmpty())) {
            Toast.makeText(this, "رابط التسجيل غير صحيح. استخدم الرابط الذي أرسلته الإدارة.", Toast.LENGTH_LONG).show()
            return
        }
        pendingUrl = raw
        if (!hasLocationPermission()) {
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), REQUEST_LOCATION)
            return
        }
        loadPendingRegistration()
    }

    private fun loadPendingRegistration() {
        val url = pendingUrl ?: return
        webView.visibility = View.VISIBLE
        workerToken = null
        startButton.isEnabled = false
        consent.isChecked = false
        status.text = "جارٍ فتح رابط التسجيل..."
        webView.loadUrl(url)
    }

    private fun captureWorkerToken(uri: Uri): Boolean {
        if (uri.scheme == "https" && uri.host == "raqeeb-chi.vercel.app" && uri.path == "/worker.html") {
            val token = uri.getQueryParameter("token").orEmpty()
            if (Regex("^[a-fA-F0-9]{64}$").matches(token)) {
                workerToken = token
                runOnUiThread {
                    webView.stopLoading()
                    status.text = "تم تسجيل العامل. فعّل الموافقة أدناه لبدء التتبع الأصلي في الخلفية."
                    startButton.isEnabled = consent.isChecked
                }
                return true
            }
        }
        return false
    }

    private fun startTracking() {
        val token = workerToken
        if (token.isNullOrBlank() || !consent.isChecked) {
            Toast.makeText(this, "أكّد موافقتك أولاً.", Toast.LENGTH_LONG).show()
            return
        }
        if (!hasLocationPermission()) {
            Toast.makeText(this, "اسمح للتطبيق باستخدام الموقع أولاً.", Toast.LENGTH_LONG).show()
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), REQUEST_LOCATION)
            return
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_NOTIFICATIONS)
            return
        }
        startServiceNow(token)
    }

    private fun startServiceNow(token: String) {
        val service = Intent(this, TrackingService::class.java).putExtra(TrackingService.EXTRA_TOKEN, token)
        ContextCompat.startForegroundService(this, service)
        status.text = "جارٍ تفعيل مشاركة الموقع. سيظهر إشعار رقيب أثناء عملها."
        startButton.isEnabled = false
    }

    private fun stopTracking() {
        startService(Intent(this, TrackingService::class.java).setAction(TrackingService.ACTION_STOP))
        status.text = "تم إرسال طلب إيقاف مشاركة الموقع."
        startButton.isEnabled = workerToken != null && consent.isChecked
    }

    private fun hasLocationPermission(): Boolean =
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_LOCATION) {
            if (hasLocationPermission()) loadPendingRegistration()
            else status.text = "لم تمنح إذن الموقع؛ لن يتم التسجيل أو التتبع."
        } else if (requestCode == REQUEST_NOTIFICATIONS) {
            if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
                workerToken?.let(::startServiceNow)
            } else {
                status.text = "لم يتم منح إذن الإشعارات؛ لم يبدأ التتبع حتى يبقى إشعار المشاركة واضحاً."
            }
        }
    }

    override fun onDestroy() {
        webView.stopLoading()
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val REQUEST_LOCATION = 10
        private const val REQUEST_NOTIFICATIONS = 11
    }
}
