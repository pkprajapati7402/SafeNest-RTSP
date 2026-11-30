package com.safenest.alertcall

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit

class AlertListenerService : Service() {

    companion object {
        @Volatile var isRunning = false
        @Volatile var isConnected = false
        private var activeSocket: WebSocket? = null
        private var baseHttpUrl: String = ""
        private var deviceId: String = ""

        private const val CHANNEL_SERVICE = "safenest_service"
        private const val CHANNEL_CALL = "safenest_incoming_call"

        fun sendCallResponse(
            context: Context,
            clipId: String,
            videoId: String,
            action: String,
            caption: String,
            stage: String,
            score: Double
        ) {
            val payload = JSONObject().apply {
                put("type", "response")
                put("clip_id", clipId)
                put("video_id", videoId)
                put("action", action)
                put("device_id", deviceId)
                put("caption", caption)
                put("stage", stage)
                put("score", score)
            }

            val sentViaWs = activeSocket?.send(payload.toString()) == true
            if (!sentViaWs && baseHttpUrl.isNotEmpty()) {
                // HTTP fallback if socket briefly reconnecting
                Thread {
                    try {
                        val client = OkHttpClient()
                        val mediaType = "application/json; charset=utf-8".toMediaType()
                        val reqBody = payload.toString().toRequestBody(mediaType)
                        val req = Request.Builder()
                            .url("$baseHttpUrl/api/alerts/$clipId/respond")
                            .post(reqBody)
                            .build()
                        client.newCall(req).execute().close()
                    } catch (_: Exception) { }
                }.start()
            }

            appendLog(context, "Responded '$action' for $clipId")
        }

        fun appendLog(context: Context, line: String) {
            val prefs = context.getSharedPreferences("safenest_prefs", Context.MODE_PRIVATE)
            val ts = SimpleDateFormat("HH:mm:ss", Locale.US).format(Date())
            val prev = prefs.getString("alert_log", "") ?: ""
            val updated = ("[$ts] $line\n$prev").lines().take(25).joinToString("\n")
            prefs.edit().putString("alert_log", updated).apply()
            context.sendBroadcast(Intent("com.safenest.alertcall.STATUS_CHANGED"))
        }
    }

    private val handler = Handler(Looper.getMainLooper())
    private val client = OkHttpClient.Builder()
        .pingInterval(20, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .build()

    private var serverUrl = ""
    private var deviceName = "Guard Phone"
    private var shouldStop = false

    override fun onCreate() {
        super.onCreate()
        isRunning = true
        deviceId = Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID)
            ?: "android-guard"
        createNotificationChannels()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val prefs = getSharedPreferences("safenest_prefs", MODE_PRIVATE)
        serverUrl = intent?.getStringExtra("server_url")
            ?: prefs.getString("server_url", "") ?: ""
        deviceName = intent?.getStringExtra("device_name")
            ?: prefs.getString("device_name", "Guard Phone") ?: "Guard Phone"

        baseHttpUrl = toHttpBase(serverUrl)

        val notif = NotificationCompat.Builder(this, CHANNEL_SERVICE)
            .setContentTitle("SafeNest Armed")
            .setContentText("Listening for real-time security call alerts")
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setOngoing(true)
            .build()
        startForeground(101, notif)

        shouldStop = false
        connectWebSocket()
        return START_STICKY
    }

    override fun onDestroy() {
        shouldStop = true
        isRunning = false
        isConnected = false
        handler.removeCallbacksAndMessages(null)
        activeSocket?.close(1000, "Service stopped")
        activeSocket = null
        sendBroadcast(Intent("com.safenest.alertcall.STATUS_CHANGED"))
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun toWsBase(raw: String): String {
        val clean = raw.trim().trimEnd('/')
        return when {
            clean.startsWith("https://") -> "wss://" + clean.removePrefix("https://")
            clean.startsWith("http://") -> "ws://" + clean.removePrefix("http://")
            clean.startsWith("wss://") || clean.startsWith("ws://") -> clean
            else -> "ws://$clean"
        }
    }

    private fun toHttpBase(raw: String): String {
        val clean = raw.trim().trimEnd('/')
        return when {
            clean.startsWith("wss://") -> "https://" + clean.removePrefix("wss://")
            clean.startsWith("ws://") -> "http://" + clean.removePrefix("ws://")
            clean.startsWith("https://") || clean.startsWith("http://") -> clean
            else -> "http://$clean"
        }
    }

    private fun connectWebSocket() {
        if (shouldStop || serverUrl.isBlank()) return
        val wsBase = toWsBase(serverUrl)
        val encName = URLEncoder.encode(deviceName, "UTF-8")
        val fullUrl = "$wsBase/ws/device/alerts?device_id=$deviceId&device_name=$encName"

        val request = Request.Builder().url(fullUrl).build()
        activeSocket?.cancel()
        activeSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                isConnected = true
                appendLog(this@AlertListenerService, "Connected to $wsBase")
                sendBroadcast(Intent("com.safenest.alertcall.STATUS_CHANGED"))
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                try {
                    val obj = JSONObject(text)
                    if (obj.optString("type") == "incoming_call") {
                        triggerIncomingCallScreen(obj)
                    }
                } catch (_: Exception) { }
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                isConnected = false
                sendBroadcast(Intent("com.safenest.alertcall.STATUS_CHANGED"))
                scheduleReconnect()
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                isConnected = false
                sendBroadcast(Intent("com.safenest.alertcall.STATUS_CHANGED"))
                scheduleReconnect()
            }
        })
    }

    private fun scheduleReconnect() {
        if (shouldStop) return
        handler.postDelayed({ connectWebSocket() }, 4000)
    }

    private fun triggerIncomingCallScreen(obj: JSONObject) {
        val clipId = obj.optString("clip_id", "alert_${System.currentTimeMillis()}")
        val videoId = obj.optString("video_id", "webcam")
        val cameraName = obj.optString("camera_name", "Laptop Webcam")
        val stage = obj.optString("stage", "Stage C")
        val score = obj.optDouble("score", 0.9)
        val caption = obj.optString("caption", "Critical security incident detected.")

        appendLog(this, "INCOMING CALL: $cameraName [$stage ${(score * 100).toInt()}%]")

        val fullScreenIntent = Intent(this, CallAlertActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("clip_id", clipId)
            putExtra("video_id", videoId)
            putExtra("camera_name", cameraName)
            putExtra("stage", stage)
            putExtra("score", score)
            putExtra("caption", caption)
        }

        val fullScreenPending = PendingIntent.getActivity(
            this,
            202,
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val declineIntent = PendingIntent.getActivity(
            this, 203, fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val caller = Person.Builder().setName("SafeNest · $cameraName").setImportant(true).build()
        val notif = NotificationCompat.Builder(this, CHANNEL_CALL)
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setContentTitle("Security Alert Call ($stage)")
            .setContentText(caption)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(caller, declineIntent, fullScreenPending))
            .setFullScreenIntent(fullScreenPending, true)
            .setAutoCancel(true)
            .build()

        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(202, notif)

        try {
            startActivity(fullScreenIntent)
        } catch (_: Exception) { }
    }

    private fun createNotificationChannels() {
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_SERVICE,
                    "SafeNest Background Listener",
                    NotificationManager.IMPORTANCE_LOW
                )
            )
            nm.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_CALL,
                    "SafeNest Incoming Alert Calls",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Full-screen incoming security call alerts"
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                }
            )
        }
    }
}
