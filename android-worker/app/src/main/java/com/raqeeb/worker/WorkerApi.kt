package com.raqeeb.worker

import android.location.Location
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

internal object WorkerApi {
    private val endpoint = "${BuildConfig.SUPABASE_URL}/functions/v1/worker-tracking"

    fun sendLocation(token: String, location: Location) {
        post(JSONObject().apply {
            put("action", "location")
            put("token", token)
            put("latitude", location.latitude)
            put("longitude", location.longitude)
            put("accuracy", location.accuracy.toDouble())
        })
    }

    fun setConsent(token: String, accepted: Boolean) {
        post(JSONObject().apply {
            put("action", "consent")
            put("token", token)
            put("accept", accepted)
        })
    }

    private fun post(body: JSONObject) {
        val connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10_000
            readTimeout = 10_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("apikey", BuildConfig.SUPABASE_ANON_KEY)
        }
        try {
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            if (code !in 200..299) {
                val message = connection.errorStream?.bufferedReader()?.use { it.readText() }
                throw IllegalStateException("Tracking request failed ($code): ${message.orEmpty()}")
            }
            connection.inputStream?.close()
        } finally {
            connection.disconnect()
        }
    }
}
