package com.raqeeb.worker

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

internal object SecureTokenStore {
    private const val FILE = "raqeeb_worker_secure"
    private const val TOKEN = "worker_token"

    private fun preferences(context: Context) = EncryptedSharedPreferences.create(
        context,
        FILE,
        MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build(),
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )

    fun save(context: Context, token: String) {
        preferences(context).edit().putString(TOKEN, token).apply()
    }

    fun read(context: Context): String? = preferences(context).getString(TOKEN, null)

    fun clear(context: Context) {
        preferences(context).edit().remove(TOKEN).apply()
    }
}
