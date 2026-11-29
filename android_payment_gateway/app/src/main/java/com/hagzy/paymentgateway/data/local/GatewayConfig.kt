package com.hagzy.paymentgateway.data.local

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.hagzy.paymentgateway.BuildConfig
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class GatewayConfig(context: Context) {

    private val prefs = context.applicationContext.getSharedPreferences(
        PREFS_NAME,
        Context.MODE_PRIVATE
    )

    var webhookUrl: String
        get() {
            val saved = prefs.getString(KEY_WEBHOOK_URL, null)?.trim()
            val candidate = if (!saved.isNullOrEmpty()) saved else {
                val buildDefault = BuildConfig.WEBHOOK_URL.trim()
                if (buildDefault.isNotEmpty()) buildDefault else DEFAULT_WEBHOOK_URL
            }
            return normalizeListenerUrl(candidate)
        }
        set(value) {
            prefs.edit().putString(KEY_WEBHOOK_URL, normalizeListenerUrl(value)).apply()
        }

    var webhookSecret: String
        get() {
            val enc = prefs.getString(KEY_WEBHOOK_SECRET_ENC, null)?.trim()
            if (!enc.isNullOrEmpty()) {
                decryptSecret(enc)?.let { if (it.isNotEmpty()) return it }
            }
            // Transparently migrate legacy plaintext preference into Keystore-encrypted slot
            val legacyPlain = prefs.getString(KEY_WEBHOOK_SECRET, null)?.trim()
            if (!legacyPlain.isNullOrEmpty()) {
                webhookSecret = legacyPlain
                prefs.edit().remove(KEY_WEBHOOK_SECRET).apply()
                return legacyPlain
            }
            return BuildConfig.WEBHOOK_SECRET.trim()
        }
        set(value) {
            val clean = value.trim()
            if (clean.isEmpty()) {
                prefs.edit().remove(KEY_WEBHOOK_SECRET_ENC).remove(KEY_WEBHOOK_SECRET).apply()
                return
            }
            val encrypted = encryptSecret(clean)
            if (encrypted != null) {
                prefs.edit().putString(KEY_WEBHOOK_SECRET_ENC, encrypted).remove(KEY_WEBHOOK_SECRET).apply()
            } else {
                prefs.edit().putString(KEY_WEBHOOK_SECRET, clean).apply()
            }
        }

    var lastHeartbeatAt: Long
        get() = prefs.getLong(KEY_LAST_HEARTBEAT_AT, 0L)
        set(value) {
            prefs.edit().putLong(KEY_LAST_HEARTBEAT_AT, value).apply()
        }

    var lastHeartbeatStatus: String
        get() = prefs.getString(KEY_LAST_HEARTBEAT_STATUS, null) ?: DEFAULT_HEARTBEAT_STATUS
        set(value) {
            prefs.edit().putString(KEY_LAST_HEARTBEAT_STATUS, value).apply()
        }

    fun getHeartbeatUrl(): String = getHeartbeatUrl(webhookUrl)

    private fun getOrCreateAesKey(): SecretKey {
        val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        (ks.getKey(KEYSTORE_ALIAS, null) as? SecretKey)?.let { return it }
        val keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEYSTORE_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        keyGen.init(spec)
        return keyGen.generateKey()
    }

    private fun encryptSecret(plain: String): String? {
        return try {
            val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateAesKey())
            val iv = cipher.iv
            val ciphertext = cipher.doFinal(plain.toByteArray(StandardCharsets.UTF_8))
            "${Base64.encodeToString(iv, Base64.NO_WRAP)}:${Base64.encodeToString(ciphertext, Base64.NO_WRAP)}"
        } catch (_: Exception) {
            null
        }
    }

    private fun decryptSecret(encoded: String): String? {
        return try {
            val parts = encoded.split(':', limit = 2)
            if (parts.size != 2) return null
            val iv = Base64.decode(parts[0], Base64.NO_WRAP)
            val ciphertext = Base64.decode(parts[1], Base64.NO_WRAP)
            val cipher = Cipher.getInstance(AES_GCM_TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateAesKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    companion object {
        private const val PREFS_NAME = "hagzy_gateway_prefs"
        private const val KEY_WEBHOOK_URL = "webhook_url"
        private const val KEY_WEBHOOK_SECRET = "webhook_secret"
        private const val KEY_WEBHOOK_SECRET_ENC = "webhook_secret_enc"
        private const val KEY_LAST_HEARTBEAT_AT = "last_heartbeat_at"
        private const val KEY_LAST_HEARTBEAT_STATUS = "last_heartbeat_status"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEYSTORE_ALIAS = "HagzyGatewaySecretKey"
        private const val AES_GCM_TRANSFORMATION = "AES/GCM/NoPadding"

        const val DEFAULT_WEBHOOK_URL = "https://qgimngblsrfgzavuxpde.supabase.co/functions/v1/hagzy-api/api/payments/listener"
        const val DEFAULT_HEARTBEAT_STATUS = "Never connected"

        fun normalizeListenerUrl(raw: String): String {
            val cleaned = raw.trim()
            if (cleaned.isEmpty()) return DEFAULT_WEBHOOK_URL
            return if (cleaned.endsWith("/api/payments/webhook")) {
                cleaned.removeSuffix("/webhook") + "/listener"
            } else {
                cleaned
            }
        }

        fun getHeartbeatUrl(webhookUrl: String): String {
            val cleaned = webhookUrl.trim().trimEnd('/')
            val baseInput = if (cleaned.isEmpty()) DEFAULT_WEBHOOK_URL else cleaned
            val withoutQuery = baseInput.substringBefore('?')

            val apiPaymentsIdx = withoutQuery.indexOf("/api/payments")
            if (apiPaymentsIdx >= 0) {
                return withoutQuery.substring(0, apiPaymentsIdx) + "/api/payments/listener/heartbeat"
            }

            if (withoutQuery.endsWith("/api")) {
                return "$withoutQuery/payments/listener/heartbeat"
            }

            return "$withoutQuery/api/payments/listener/heartbeat"
        }
    }
}

