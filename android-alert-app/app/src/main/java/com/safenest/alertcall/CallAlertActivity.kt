package com.safenest.alertcall

import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.tts.TextToSpeech
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import java.util.Locale

class CallAlertActivity : AppCompatActivity(), TextToSpeech.OnInitListener {

    private var mediaPlayer: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var answered = false
    private val handler = Handler(Looper.getMainLooper())

    private var clipId = ""
    private var videoId = ""
    private var cameraName = "Laptop Webcam"
    private var stage = "Stage C"
    private var score = 0.90
    private var caption = "Critical security alert detected."

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Wake screen and show over lock screen
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
            val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
            km.requestDismissKeyguard(this, null)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            )
        }

        setContentView(R.layout.activity_call_alert)

        clipId = intent.getStringExtra("clip_id") ?: "alert_${System.currentTimeMillis()}"
        videoId = intent.getStringExtra("video_id") ?: "webcam"
        cameraName = intent.getStringExtra("camera_name") ?: "Laptop Webcam"
        stage = intent.getStringExtra("stage") ?: "Stage C"
        score = intent.getDoubleExtra("score", 0.90)
        caption = intent.getStringExtra("caption") ?: "Critical security alert detected."

        val tvCallState: TextView = findViewById(R.id.tvCallState)
        val tvCameraSeverity: TextView = findViewById(R.id.tvCameraSeverity)
        val tvAlertCaption: TextView = findViewById(R.id.tvAlertCaption)
        val layoutRinging: LinearLayout = findViewById(R.id.layoutRingingActions)
        val layoutInCall: LinearLayout = findViewById(R.id.layoutInCallActions)

        tvCameraSeverity.text = "$cameraName · $stage (${(score * 100).toInt()}%)"
        tvAlertCaption.text = caption

        tts = TextToSpeech(this, this)
        startRinging()

        // Auto-stop ring after 45s if unanswered
        handler.postDelayed({
            if (!answered && !isFinishing) {
                stopRinging()
                AlertListenerService.sendCallResponse(this, clipId, videoId, "missed", caption, stage, score)
                finish()
            }
        }, 45_000)

        findViewById<Button>(R.id.btnAnswer).setOnClickListener {
            answered = true
            stopRinging()
            cancelCallNotification()
            tvCallState.text = "CONNECTED · AI VOICE BRIEFING"
            layoutRinging.visibility = View.GONE
            layoutInCall.visibility = View.VISIBLE
            speakAlertBriefing()
        }

        findViewById<Button>(R.id.btnDecline).setOnClickListener {
            stopRinging()
            cancelCallNotification()
            AlertListenerService.sendCallResponse(this, clipId, videoId, "declined", caption, stage, score)
            finish()
        }

        findViewById<Button>(R.id.btnAckEnd).setOnClickListener {
            AlertListenerService.sendCallResponse(this, clipId, videoId, "accepted", caption, stage, score)
            finish()
        }

        findViewById<Button>(R.id.btnFalseAlarm).setOnClickListener {
            AlertListenerService.sendCallResponse(this, clipId, videoId, "false_alarm", caption, stage, score)
            finish()
        }
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            tts?.language = Locale.US
            ttsReady = true
            if (answered) {
                speakAlertBriefing()
            }
        }
    }

    private fun speakAlertBriefing() {
        if (!ttsReady) return
        val cleanMsg = caption
            .replace(Regex("""\[\d+(?:\.\d+)?s\s*[–-]\s*\d+(?:\.\d+)?s\]\s*"""), "")
            .replace(Regex("""\(margin=[^)]+\)"""), "")
            .replace("Classification:", "")
            .replace("_", " ")
            .trim()
        val speech = "SafeNest security alert on $cameraName. $stage priority. $cleanMsg"
        tts?.speak(speech, TextToSpeech.QUEUE_FLUSH, null, "safenest_alert")
    }

    private fun startRinging() {
        try {
            val ringUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            mediaPlayer = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                setDataSource(this@CallAlertActivity, ringUri)
                isLooping = true
                prepare()
                start()
            }
        } catch (_: Exception) { }

        try {
            vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vm.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }
            val pattern = longArrayOf(0, 600, 400, 600, 800)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator?.vibrate(VibrationEffect.createWaveform(pattern, 0))
            } else {
                @Suppress("DEPRECATION")
                vibrator?.vibrate(pattern, 0)
            }
        } catch (_: Exception) { }
    }

    private fun stopRinging() {
        try {
            mediaPlayer?.stop()
            mediaPlayer?.release()
        } catch (_: Exception) { }
        mediaPlayer = null
        try {
            vibrator?.cancel()
        } catch (_: Exception) { }
    }

    private fun cancelCallNotification() {
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        nm.cancel(202)
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        stopRinging()
        tts?.stop()
        tts?.shutdown()
        super.onDestroy()
    }
}
