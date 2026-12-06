package account

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/sha256"
	"testing"
)

func TestDecryptSPDRoundTrip(t *testing.T) {
	key := bytes.Repeat([]byte{1}, 32)
	plain := append([]byte("<dict><key>adsid</key><string>1</string></dict>"), 0, 0)
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte("extra data key:"))
	aesKey := mac.Sum(nil)
	mac = hmac.New(sha256.New, key)
	mac.Write([]byte("extra data iv:"))
	iv := mac.Sum(nil)[:16]
	padding := aes.BlockSize - len(plain)%aes.BlockSize
	plain = append(plain, bytes.Repeat([]byte{byte(padding)}, padding)...)
	block, err := aes.NewCipher(aesKey)
	if err != nil {
		t.Fatal(err)
	}
	ciphertext := make([]byte, len(plain))
	cipher.NewCBCEncrypter(block, iv).CryptBlocks(ciphertext, plain)
	got, err := decryptSPD(key, ciphertext)
	if err != nil {
		t.Fatal(err)
	}
	want := bytes.TrimRight(plain[:len(plain)-padding], "\x00")
	if !bytes.Equal(got, want) {
		t.Fatalf("got=%x want=%x", got, want)
	}
}

func TestPasswordKeySupportsAppleProtocols(t *testing.T) {
	salt := []byte("salt")
	if bytes.Equal(passwordKey("password", salt, 10, "s2k"), passwordKey("password", salt, 10, "s2k_fo")) {
		t.Fatal("protocols must differ")
	}
}
