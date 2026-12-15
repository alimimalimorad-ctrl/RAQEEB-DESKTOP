package com.raqeeb.worker

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import java.util.concurrent.Executors

class TrackingService : Service() {
    private lateinit var locationManager: LocationManager
    private val network = Executors.newSingleThreadExecutor()
    private var listener: LocationListener? = null
    private var lastSentAt = 0L
    @Volatile private var stoppedByUser = false

    override fun onCreate() {
        super.onCreate()
        locationManager = getSystemService(LOCATION_SERVICE) as LocationManager
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSharing()
            return START_NOT_STICKY
        }

        val supplied = intent?.getStringExtra(EXTRA_TOKEN)
        if (!supplied.isNullOrBlank()) SecureTokenStore.save(this, supplied)
        val token = supplied ?: SecureTokenStore.read(this)
        if (token.isNullOrBlank()) {
            stopSelf()
            return START_NOT_STICKY
        }

        stoppedByUser = false
        startAsForeground("جارٍ تفعيل موافقتك على مشاركة الموقع…")
        // Activate server-side consent before requesting or transmitting location updates.
        network.execute {
            try {
                WorkerApi.setConsent(token, true)
                android.os.Handler(Looper.getMainLooper()).post {
                    if (!stoppedByUser) beginLocationUpdates(token)
                }
            } catch (error: Throwable) {
                android.os.Handler(Looper.getMainLooper()).post {
                    if (!stoppedByUser) {
                        updateNotification("تعذر تفعيل مشاركة الموقع على الخادم. أوقفنا التتبع؛ تحقق من الإنترنت ثم أعد المحاولة.")
                        stopSharing()
                    }
                }
            }
        }
        return START_STICKY
    }

    private fun startAsForeground(message: String) {
        val stopIntent = Intent(this, TrackingService::class.java).setAction(ACTION_STOP)
        val stopPending = PendingIntent.getService(
            this, 41, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("رقيب: مشاركة الموقع نشطة")
            .setContentText(message)
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .addAction(android.R.drawable.ic_media_pause, "إيقاف المشاركة", stopPending)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun beginLocationUpdates(token: String) {
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED &&
            checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            stopSharing()
            return
        }

        val gpsAvailable = runCatching { locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER) }.getOrDefault(false)
        val provider = if (gpsAvailable) LocationManager.GPS_PROVIDER else LocationManager.NETWORK_PROVIDER
        val nextListener = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                val now = System.currentTimeMillis()
                if (stoppedByUser || now - lastSentAt < 5_000L) return
                lastSentAt = now
                network.execute {
                    runCatching { WorkerApi.sendLocation(token, location) }
                        .onFailure {
                            if (!stoppedByUser) updateNotification("تعذر إرسال آخر تحديث. تحقق من اتصال الإنترنت.")
                        }
                        .onSuccess {
                            if (!stoppedByUser) updateNotification("المشاركة نشطة · دقة GPS التقريبية ${location.accuracy.toInt()} متر")
                        }
                }
            }
            @Deprecated("Deprecated by Android")
            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
            override fun onProviderEnabled(provider: String) = Unit
            override fun onProviderDisabled(provider: String) {
                updateNotification("خدمة الموقع متوقفة على الجهاز.")
            }
        }
        listener = nextListener
        try {
            locationManager.requestLocationUpdates(provider, 5_000L, 0f, nextListener, Looper.getMainLooper())
            locationManager.getLastKnownLocation(provider)?.let(nextListener::onLocationChanged)
        } catch (_: SecurityException) {
            stopSharing()
        } catch (_: IllegalArgumentException) {
            updateNotification("لا يتوفر مزود موقع مناسب على هذا الجهاز.")
        }
    }

    private fun updateNotification(message: String) {
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("رقيب: مشاركة الموقع نشطة")
            .setContentText(message)
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .build()
        getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, notification)
    }

    private fun stopSharing() {
        stoppedByUser = true
        listener?.let { runCatching { locationManager.removeUpdates(it) } }
        listener = null
        SecureTokenStore.read(this)?.let { token ->
            network.execute { runCatching { WorkerApi.setConsent(token, false) } }
        }
        SecureTokenStore.clear(this)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(CHANNEL_ID, "مشاركة موقع رقيب", NotificationManager.IMPORTANCE_LOW)
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    override fun onDestroy() {
        listener?.let { runCatching { locationManager.removeUpdates(it) } }
        listener = null
        network.shutdown()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_STOP = "com.raqeeb.worker.STOP_TRACKING"
        const val EXTRA_TOKEN = "worker_token"
        private const val CHANNEL_ID = "raqeeb_location_tracking"
        private const val NOTIFICATION_ID = 2001
    }
}
