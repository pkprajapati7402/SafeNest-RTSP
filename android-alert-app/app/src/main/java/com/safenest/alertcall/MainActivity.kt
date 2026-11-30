package com.safenest.alertcall

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var tvStatus: TextView
    private lateinit var etServerUrl: EditText
    private lateinit var etDeviceName: EditText
    private lateinit var btnToggleArm: Button
    private lateinit var btnLocalTest: Button
    private lateinit var tvLog: TextView

    private val statusReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            updateUiFromPrefs()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        tvStatus = findViewById(R.id.tvStatus)
        etServerUrl = findViewById(R.id.etServerUrl)
        etDeviceName = findViewById(R.id.etDeviceName)
        btnToggleArm = findViewById(R.id.btnToggleArm)
        btnLocalTest = findViewById(R.id.btnLocalTest)
        tvLog = findViewById(R.id.tvLog)

        val prefs = getSharedPreferences("safenest_prefs", MODE_PRIVATE)
        etServerUrl.setText(prefs.getString("server_url", "http://192.168.1.10:8000"))
        etDeviceName.setText(prefs.getString("device_name", Build.MODEL ?: "Guard Phone"))

        requestRuntimePermissions()

        btnToggleArm.setOnClickListener {
            val url = etServerUrl.text.toString().trim()
            val devName = etDeviceName.text.toString().trim().ifEmpty { "Guard Phone" }
            prefs.edit()
                .putString("server_url", url)
                .putString("device_name", devName)
                .apply()

            if (AlertListenerService.isRunning) {
                stopService(Intent(this, AlertListenerService::class.java))
            } else {
                val svcIntent = Intent(this, AlertListenerService::class.java).apply {
                    putExtra("server_url", url)
                    putExtra("device_name", devName)
                }
                ContextCompat.startForegroundService(this, svcIntent)
            }
            tvStatus.postDelayed({ updateUiFromPrefs() }, 300)
        }

        btnLocalTest.setOnClickListener {
            val testIntent = Intent(this, CallAlertActivity::class.java).apply {
                putExtra("clip_id", "alert_preview_${System.currentTimeMillis()}")
                putExtra("video_id", "live_feed")
                putExtra("camera_name", "Main Entrance Camera")
                putExtra("stage", "Stage C")
                putExtra("score", 0.94)
                putExtra("caption", "Unauthorized masked individual detected near the monitored entrance. Immediate verification required.")
            }
            startActivity(testIntent)
        }
    }

    override fun onResume() {
        super.onResume()
        val filter = IntentFilter("com.safenest.alertcall.STATUS_CHANGED")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(statusReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            registerReceiver(statusReceiver, filter)
        }
        updateUiFromPrefs()
    }

    override fun onPause() {
        super.onPause()
        unregisterReceiver(statusReceiver)
    }

    private fun updateUiFromPrefs() {
        val prefs = getSharedPreferences("safenest_prefs", MODE_PRIVATE)
        val connected = AlertListenerService.isConnected
        val running = AlertListenerService.isRunning

        when {
            connected -> {
                tvStatus.text = "Status: Armed & Connected"
                tvStatus.setTextColor(Color.parseColor("#16A34A"))
                btnToggleArm.text = "Disconnect"
            }
            running -> {
                tvStatus.text = "Status: Connecting / Retrying..."
                tvStatus.setTextColor(Color.parseColor("#D97706"))
                btnToggleArm.text = "Stop Service"
            }
            else -> {
                tvStatus.text = "Status: Disconnected"
                tvStatus.setTextColor(Color.parseColor("#DC2626"))
                btnToggleArm.text = "Connect & Arm Device"
            }
        }

        val log = prefs.getString("alert_log", "No alerts received yet.")
        tvLog.text = log
    }

    private fun requestRuntimePermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    1001
                )
            }
        }
    }
}
