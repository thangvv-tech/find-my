package reports

import (
	"encoding/base64"
	"errors"
	"testing"

	"github.com/thangvv-tech/find-my-go/accessory"
)

func TestDecryptRejectsTruncatedPayload(t *testing.T) {
	_, err := decryptReport(accessory.KeyPair{}, []byte{1, 2, 3})
	if !errors.Is(err, ErrInvalidReport) {
		t.Fatalf("error = %v, want ErrInvalidReport", err)
	}
}

func TestDecryptRejectsInvalidBase64(t *testing.T) {
	_, err := Decode("!", accessory.KeyPair{})
	if !errors.Is(err, ErrInvalidReport) {
		t.Fatalf("error = %v, want ErrInvalidReport", err)
	}
}

func TestDecodeRejectsPayloadWithoutEncryptionData(t *testing.T) {
	_, err := Decode(base64.StdEncoding.EncodeToString(make([]byte, 84)), accessory.KeyPair{})
	if !errors.Is(err, ErrInvalidReport) {
		t.Fatalf("error = %v, want ErrInvalidReport", err)
	}
}
