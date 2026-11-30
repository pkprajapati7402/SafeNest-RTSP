# SafeNest Call-Alert Android App (Free Twilio Alternative)

A minimal Kotlin Android app that connects to the SafeNest backend over WebSocket—requiring **zero Firebase, zero Twilio, and zero credit cards**—and rings your Android phone like an incoming phone call whenever a critical Stage C alert fires.

## Features
- Persistent WebSocket listener (`AlertListenerService`) with auto-reconnect.
- Full-screen **Incoming Security Call** screen (`CallAlertActivity`) that wakes the lock screen and loops your phone's ringtone + vibration.
- Built-in Android `TextToSpeech` reads the incident summary aloud as soon as you tap **Answer**.
- Sends **Acknowledge** (`accepted`), **Decline** (`declined`), or **False Alarm** (`false_alarm`) responses straight back to the SafeNest dashboard.

## Quick Setup (Android Studio)
1. Open the `android-alert-app/` folder in **Android Studio**.
2. Connect your Android phone via USB (with USB Debugging enabled) and click **Run ▶**.
3. On the app's main screen:
   - Enter the Backend URL shown in the SafeNest **Live Webcam** panel (e.g. `http://<your-laptop-ip>:8000` on local Wi-Fi, or `https://<your-tunnel>.trycloudflare.com` when using Colab).
   - Tap **Connect & Arm Device** (allow Notifications if prompted).
4. Click **Trigger Test Phone Ring** from the SafeNest web dashboard (or tap **Local Test Ring & TTS** on the phone) to verify the incoming call ring and AI voice briefing.
