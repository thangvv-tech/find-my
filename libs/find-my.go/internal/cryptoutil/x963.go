// Package cryptoutil implements Search Party cryptographic primitives.
package cryptoutil

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha256"
	"encoding/binary"
)

// X963 derives length bytes with the ANSI X9.63 SHA-256 KDF.
func X963(shared, info []byte, length int) []byte {
	if length < 0 {
		return nil
	}
	result := make([]byte, 0, length)
	for counter := uint32(1); len(result) < length; counter++ {
		hash := sha256.New()
		hash.Write(shared)
		var encoded [4]byte
		binary.BigEndian.PutUint32(encoded[:], counter)
		hash.Write(encoded[:])
		hash.Write(info)
		result = append(result, hash.Sum(nil)...)
	}
	return result[:length]
}

// DecryptGCM decrypts ciphertext with an AES-GCM key and nonce.
func DecryptGCM(key, nonce, ciphertext, additionalData []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCMWithNonceSize(block, len(nonce))
	if err != nil {
		return nil, err
	}
	return gcm.Open(nil, nonce, ciphertext, additionalData)
}

// EncryptGCM encrypts plaintext with AES-GCM, returning ciphertext+tag concatenated.
func EncryptGCM(key, nonce, plaintext, additionalData []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCMWithNonceSize(block, len(nonce))
	if err != nil {
		return nil, err
	}
	return gcm.Seal(nil, nonce, plaintext, additionalData), nil
}
