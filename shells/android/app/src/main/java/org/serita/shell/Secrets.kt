package org.serita.shell

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyProperties
import java.io.File
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec

/**
 * One text, the page's tokens and passwords, in a file encrypted with AES-256-GCM. The key is made by the phone's Keystore and never leaves it,
 * so a copy of the file is of no use anywhere else. The file is in the folder that backups and transfers to a new phone leave out.
 */
class Secrets(dir: File) {
    /** [text] is null when nothing is kept; [lost] says that something is, but this phone's key does not open it. */
    class Kept(val text: String?, val lost: Boolean)

    private val file = File(dir, "secrets")
    private val fresh = File(dir, "secrets.new")

    fun read(): Kept {
        if (!file.exists()) return Kept(null, false)
        val bytes = file.readBytes()
        return try {
            val key = key() ?: return Kept(null, true)
            val cipher = Cipher.getInstance(CIPHER)
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG_BITS, bytes, 0, IV_BYTES))
            Kept(String(cipher.doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES), Charsets.UTF_8), false)
        } catch (e: GeneralSecurityException) { Kept(null, true) } catch (e: IllegalArgumentException) { Kept(null, true) } // the second: a file cut short
    }

    /** Replaces the whole text. A key that no longer works is replaced too: nothing it encrypted is kept. */
    fun write(text: String) {
        val bytes = try { seal(key() ?: newKey(), text) } catch (e: GeneralSecurityException) { seal(newKey(), text) }
        fresh.outputStream().use { it.write(bytes); it.fd.sync() }
        if (!fresh.renameTo(file)) throw BridgeError("error", "the phone could not replace its file of saved passwords")
    }

    /** What holds the key, as the phone reports it; null when there is no key yet. */
    fun holder(): String? {
        val key = key() ?: return null
        val info = SecretKeyFactory.getInstance(key.algorithm, STORE).getKeySpec(key, KeyInfo::class.java) as KeyInfo
        @Suppress("DEPRECATION")
        val hardware = if (Build.VERSION.SDK_INT >= 31) info.securityLevel != KeyProperties.SECURITY_LEVEL_SOFTWARE && info.securityLevel != KeyProperties.SECURITY_LEVEL_UNKNOWN else info.isInsideSecureHardware
        return if (hardware) "secure hardware" else "software"
    }

    private fun seal(key: SecretKey, text: String): ByteArray {
        val cipher = Cipher.getInstance(CIPHER)
        cipher.init(Cipher.ENCRYPT_MODE, key) // the Keystore picks a new random IV each time
        return cipher.iv + cipher.doFinal(text.toByteArray(Charsets.UTF_8))
    }

    private fun key(): SecretKey? = KeyStore.getInstance(STORE).apply { load(null) }.getKey(ALIAS, null) as SecretKey?

    private fun newKey(): SecretKey = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE).apply {
        init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build())
    }.generateKey()

    private companion object {
        const val STORE = "AndroidKeyStore"
        const val ALIAS = "serita.secrets"
        const val CIPHER = "AES/GCM/NoPadding"
        const val IV_BYTES = 12
        const val TAG_BITS = 128
    }
}
