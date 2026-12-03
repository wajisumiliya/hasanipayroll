package com.hasani.payroll

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import io.flutter.plugin.common.MethodChannel
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Protect the credential with a fresh, strong biometric check for each use. */
internal class EmployeeBiometricLogin(private val activity: FragmentActivity) {
    private val preferences =
        activity.getSharedPreferences("employee_biometric_login", Context.MODE_PRIVATE)
    private val alias = "hasani.employee.biometric.v1"
    private var busy = false

    private fun canAuthenticate() =
        activity.packageManager.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT) &&
            BiometricManager.from(activity).canAuthenticate(BIOMETRIC_STRONG) ==
                BiometricManager.BIOMETRIC_SUCCESS

    private fun keyStore() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun removeCredential() {
        keyStore().deleteEntry(alias)
        check(preferences.edit().clear().commit())
    }

    private fun createKey(): SecretKey {
        val builder = KeyGenParameterSpec.Builder(
            alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            builder.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
        }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
            .apply { init(builder.build()) }.generateKey()
    }

    fun register(channel: MethodChannel) {
        channel.setMethodCallHandler { call, result ->
            if (busy) {
                result.error("BUSY", null, null)
                return@setMethodCallHandler
            }
            try {
                when (call.method) {
                    "status" -> result.success(mapOf(
                        "available" to canAuthenticate(),
                        "enabled" to (preferences.contains("credential") && keyStore().containsAlias(alias)),
                    ))
                    "remove" -> {
                        removeCredential()
                        result.success(null)
                    }
                    "removeForEmployee" -> {
                        val employeeId = call.argument<String>("employeeId")
                        val savedEmployeeId = preferences.getString("employee_id", null)
                        val matches = !employeeId.isNullOrBlank() &&
                            savedEmployeeId.equals(employeeId, ignoreCase = true)
                        if (matches) removeCredential()
                        result.success(matches)
                    }
                    "enable" -> {
                        val username = call.argument<String>("username")
                        val password = call.argument<String>("password")
                        val employeeId = call.argument<String>("employeeId")
                        if (username.isNullOrBlank() || password.isNullOrEmpty() || employeeId.isNullOrBlank()) {
                            result.error("INVALID_INPUT", null, null)
                        } else if (preferences.contains("credential") && keyStore().containsAlias(alias)) {
                            result.error("ALREADY_ENABLED", null, null)
                        } else {
                            val credential = JSONObject().put("username", username)
                                .put("password", password).put("employeeId", employeeId)
                            authenticate(result, credential)
                        }
                    }
                    "read" -> authenticate(result, null)
                    else -> result.notImplemented()
                }
            } catch (_: KeyPermanentlyInvalidatedException) {
                busy = false
                runCatching { removeCredential() }
                result.error("ENROLLMENT_CHANGED", null, null)
            } catch (_: Exception) {
                busy = false
                result.error("UNAVAILABLE", null, null)
            }
        }
    }

    private fun authenticate(result: MethodChannel.Result, credential: JSONObject?) {
        if (!canAuthenticate()) {
            result.error("UNAVAILABLE", null, null)
            return
        }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        val stored = if (credential == null) preferences.getString("credential", null) else null
        if (credential == null) {
            val key = keyStore().getKey(alias, null) as? SecretKey
            val iv = preferences.getString("iv", null)
            if (stored == null || iv == null || key == null) {
                result.error("NOT_ENABLED", null, null)
                return
            }
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)))
        } else {
            removeCredential()
            cipher.init(Cipher.ENCRYPT_MODE, createKey())
        }

        val prompt = BiometricPrompt(activity, ContextCompat.getMainExecutor(activity),
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationError(code: Int, message: CharSequence) {
                    busy = false
                    if (code == BiometricPrompt.ERROR_CANCELED ||
                        code == BiometricPrompt.ERROR_USER_CANCELED ||
                        code == BiometricPrompt.ERROR_NEGATIVE_BUTTON) {
                        result.success(null)
                    } else {
                        result.error("AUTHENTICATION_FAILED", message.toString(), null)
                    }
                }

                override fun onAuthenticationSucceeded(authentication: BiometricPrompt.AuthenticationResult) {
                    busy = false
                    try {
                        val verifiedCipher = checkNotNull(authentication.cryptoObject?.cipher)
                        if (credential != null) {
                            val encrypted = verifiedCipher.doFinal(credential.toString().toByteArray(Charsets.UTF_8))
                            check(preferences.edit()
                                .putString("credential", Base64.encodeToString(encrypted, Base64.NO_WRAP))
                                .putString("iv", Base64.encodeToString(verifiedCipher.iv, Base64.NO_WRAP))
                                .putString("employee_id", credential.getString("employeeId"))
                                .commit())
                            result.success(true)
                        } else {
                            val decoded = verifiedCipher.doFinal(Base64.decode(checkNotNull(stored), Base64.NO_WRAP))
                            val account = JSONObject(decoded.toString(Charsets.UTF_8))
                            result.success(mapOf(
                                "username" to account.getString("username"),
                                "password" to account.getString("password"),
                                "employeeId" to account.getString("employeeId"),
                            ))
                        }
                    } catch (_: Exception) {
                        result.error("CREDENTIAL_UNAVAILABLE", null, null)
                    }
                }
            })
        busy = true
        prompt.authenticate(
            BiometricPrompt.PromptInfo.Builder()
                .setTitle(if (credential == null) "Sign in to Hasani Payroll" else "Enable fingerprint login")
                .setSubtitle("Verify your identity on this device")
                .setAllowedAuthenticators(BIOMETRIC_STRONG)
                .setNegativeButtonText(if (credential == null) "Use password" else "Cancel")
                .build(),
            BiometricPrompt.CryptoObject(cipher),
        )
    }
}
