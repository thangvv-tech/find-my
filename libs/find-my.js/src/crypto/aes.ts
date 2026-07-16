import { createCipheriv, createDecipheriv } from 'crypto';

/**
 * Decrypts a payload using AES-128-GCM.
 *
 * @param key - The 16-byte decryption key.
 * @param iv - The initialization vector (nonce).
 * @param tag - The authentication tag for integrity verification.
 * @param ciphertext - The encrypted data to decrypt.
 * @returns The decrypted plaintext buffer.
 */
export function decryptAESGCM(key: Buffer, iv: Buffer, tag: Buffer, ciphertext: Buffer): Buffer {
    const decipher = createDecipheriv('aes-128-gcm', key, iv);
    decipher.setAuthTag(tag);
    let decrypted = decipher.update(ciphertext);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted;
}

/**
 * Encrypts a payload using AES-128-GCM.
 *
 * @param key - The 16-byte encryption key.
 * @param iv - The initialization vector (nonce).
 * @param plaintext - The data to encrypt.
 * @returns An object containing the resulting ciphertext and the authentication tag.
 */
export function encryptAESGCM(
    key: Buffer,
    iv: Buffer,
    plaintext: Buffer,
): { ciphertext: Buffer; tag: Buffer } {
    const cipher = createCipheriv('aes-128-gcm', key, iv);
    let ciphertext = cipher.update(plaintext);
    ciphertext = Buffer.concat([ciphertext, cipher.final()]);
    return {
        ciphertext,
        tag: cipher.getAuthTag(),
    };
}
