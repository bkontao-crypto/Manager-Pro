package com.managepro.app

import android.content.Context
import android.os.SystemClock
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Inscription du téléphone aux notifications immédiates. Les réglages viennent du serveur : rien à recompiler. */
object Push {
    @Volatile private var doneFor: String? = null      // session déjà inscrite
    @Volatile private var lastTry = 0L

    fun init(c: Context): Boolean {
        if (FirebaseApp.getApps(c).isNotEmpty()) return true
        return try {
            val j = JSONObject(Prefs.pushConfig(c) ?: return false)
            FirebaseApp.initializeApp(c, FirebaseOptions.Builder().setApiKey(j.getString("apiKey")).setApplicationId(j.getString("appId"))
                .setProjectId(j.getString("projectId")).setGcmSenderId(j.getString("senderId")).build())
            true
        } catch (e: Exception) { false }
    }

    /** Appelé souvent par le site : ne travaille qu'à la première fois, ou toutes les 5 min après un échec. */
    fun sync(context: Context) {
        val c = context.applicationContext
        val (tk, _) = Prefs.session(c) ?: return
        val now = SystemClock.elapsedRealtime()
        if (!Prefs.notifEnabled(c) || doneFor == tk || (lastTry != 0L && now - lastTry < 300_000)) return
        lastTry = now
        Thread {
            try {
                val conn = open(c, "api/push/fcm-config?package=" + c.packageName) ?: return@Thread
                if (conn.responseCode != 200) return@Thread
                val j = JSONObject(conn.inputStream.bufferedReader().readText())
                if (!j.optBoolean("enabled")) return@Thread
                Prefs.setPushConfig(c, j.toString())
                if (init(c)) FirebaseMessaging.getInstance().token.addOnSuccessListener { send(c, it) }
            } catch (e: Exception) { /* nouvel essai plus tard */ }
        }.start()
    }

    fun send(c: Context, token: String) {
        Thread {
            try {
                val tk = Prefs.session(c)?.first ?: return@Thread
                if (!Prefs.notifEnabled(c)) return@Thread
                val conn = open(c, "api/push/fcm-token") ?: return@Thread
                conn.requestMethod = "POST"; conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(JSONObject().put("token", token).toString().toByteArray()) }
                if (conn.responseCode == 200) doneFor = tk
            } catch (e: Exception) { /* nouvel essai plus tard */ }
        }.start()
    }

    /** Déconnexion ou notifications coupées : le jeton est détruit, le serveur l'oublie au prochain envoi. */
    fun unregister(c: Context) {
        doneFor = null; lastTry = 0L
        if (init(c.applicationContext)) FirebaseMessaging.getInstance().deleteToken()
    }

    private fun open(c: Context, path: String): HttpURLConnection? {
        val (tk, sid) = Prefs.session(c) ?: return null
        val conn = URL(BuildConfig.BASE_URL + path).openConnection() as HttpURLConnection
        conn.connectTimeout = 15000; conn.readTimeout = 25000
        conn.setRequestProperty("Authorization", "Bearer $tk")
        if (sid.isNotBlank()) conn.setRequestProperty("X-Station-Id", sid)
        return conn
    }
}
