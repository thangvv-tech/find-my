package reports

import (
	"crypto/aes"
	"crypto/cipher"
	"encoding/base64"
	"encoding/binary"
	"testing"
	"time"

	"github.com/thangvv-tech/find-my-go/accessory"
	"github.com/thangvv-tech/find-my-go/internal/cryptoutil"
)

func TestDecodeDecryptsTypeScriptCompatiblePayload(t *testing.T) {
	device := keyAt(t, 1)
	ephemeral := keyAt(t, 2)
	shared, err := device.SharedSecret(ephemeral.PublicBytes())
	if err != nil {
		t.Fatal(err)
	}
	material := cryptoutil.X963(shared, ephemeral.PublicBytes(), 32)
	plain := make([]byte, 10)
	binary.BigEndian.PutUint32(plain[:4], uint32(int32(105000000)))
	longitude := int32(-205000000)
	binary.BigEndian.PutUint32(plain[4:8], uint32(longitude))
	plain[8], plain[9] = 9, 0x81
	block, err := aes.NewCipher(material[:16])
	if err != nil {
		t.Fatal(err)
	}
	gcm, err := cipher.NewGCMWithNonceSize(block, len(material[16:]))
	if err != nil {
		t.Fatal(err)
	}
	sealed := gcm.Seal(nil, material[16:], plain, nil)
	payload := append([]byte{1}, ephemeral.PublicBytes()...)
	payload = append(payload, sealed...)
	got, err := Decode(base64.StdEncoding.EncodeToString(payload), device)
	if err != nil {
		t.Fatal(err)
	}
	if got.Latitude != 10.5 || got.Longitude != -20.5 || got.Accuracy != 9 || got.Confidence != 129 || got.BatteryLevel != 2 {
		t.Fatalf("location=%+v", got)
	}
}

func TestDecodeReadsApplePayloadConfidence(t *testing.T) {
	device := keyAt(t, 1)
	ephemeral := keyAt(t, 2)
	shared, err := device.SharedSecret(ephemeral.PublicBytes())
	if err != nil {
		t.Fatal(err)
	}
	material := cryptoutil.X963(shared, ephemeral.PublicBytes(), 32)
	block, err := aes.NewCipher(material[:16])
	if err != nil {
		t.Fatal(err)
	}
	gcm, err := cipher.NewGCMWithNonceSize(block, len(material[16:]))
	if err != nil {
		t.Fatal(err)
	}
	plain := make([]byte, 10)
	binary.BigEndian.PutUint32(plain[:4], 105000000)
	binary.BigEndian.PutUint32(plain[4:8], uint32(int32(205000000)))
	plain[8], plain[9] = 9, 0x81
	coreSeconds := uint32(1_700_000_000 - 978307200)
	for _, extra := range []bool{false, true} {
		payload := make([]byte, 4)
		binary.BigEndian.PutUint32(payload, coreSeconds)
		if extra {
			payload = append(payload, 0xAB)
		}
		payload = append(payload, 3) // report confidence, not encrypted status
		payload = append(payload, ephemeral.PublicBytes()...)
		payload = append(payload, gcm.Seal(nil, material[16:], plain, nil)...)
		got, err := Decode(base64.StdEncoding.EncodeToString(payload), device)
		if err != nil {
			t.Fatal(err)
		}
		if got.Confidence != 3 || got.BatteryLevel != 2 || got.Latitude != 10.5 || got.Timestamp.Unix() != 1_700_000_000 {
			t.Fatalf("extra=%v report=%+v", extra, got)
		}
	}
}

func keyAt(t *testing.T, value byte) accessory.KeyPair {
	t.Helper()
	private := make([]byte, 28)
	private[27] = value
	source, err := accessory.NewFixed([]string{base64.StdEncoding.EncodeToString(private)})
	if err != nil {
		t.Fatal(err)
	}
	keys, err := source.Keys(timeZero, timeZero)
	if err != nil {
		t.Fatal(err)
	}
	return keys[0]
}

var timeZero = time.Unix(1, 0)
