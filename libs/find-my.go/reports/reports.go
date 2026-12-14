// Package reports fetches and decrypts Apple Search Party locations.
package reports

import (
	"encoding/base64"
	"encoding/binary"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/thangvv-tech/find-my-go/accessory"
	"github.com/thangvv-tech/find-my-go/internal/cryptoutil"
)

// ErrInvalidReport reports malformed or undecryptable report data.
var ErrInvalidReport = errors.New("invalid location report")

// Location is a decrypted Search Party location.
type Location struct {
	Latitude     float64
	Longitude    float64
	Accuracy     float64
	Timestamp    time.Time
	Confidence   float64
	BatteryLevel uint8
	// Status is the raw status byte from the decrypted payload.
	// BatteryLevel == Status >> 6.
	Status uint8
}

// Decode decrypts one base64-encoded Search Party report.
func Decode(encoded string, key accessory.KeyPair) (Location, error) {
	payload, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return Location{}, fmt.Errorf("decode report: %w", errors.Join(ErrInvalidReport, err))
	}
	return decryptReport(key, payload)
}

func decryptReport(key accessory.KeyPair, payload []byte) (Location, error) {
	var timestamp time.Time
	var headerConfidence float64
	isApple := len(payload) >= 88
	if isApple {
		seconds := binary.BigEndian.Uint32(payload[:4])
		timestamp = time.Unix(int64(seconds)+978307200, 0)
		if len(payload) > 88 {
			payload = append(append([]byte(nil), payload[:4]...), payload[5:]...)
		}
		payload = payload[4:]
		headerConfidence = float64(payload[0]) // confidence in unencrypted header
	}
	if len(payload) < 84 {
		return Location{}, fmt.Errorf("report payload length %d: %w", len(payload), ErrInvalidReport)
	}
	ephemeral := payload[1:58]
	shared, err := key.SharedSecret(ephemeral)
	if err != nil {
		return Location{}, fmt.Errorf("report ECDH: %w", errors.Join(ErrInvalidReport, err))
	}
	material := cryptoutil.X963(shared, ephemeral, 32)
	ciphertext := append([]byte(nil), payload[58:68]...)
	ciphertext = append(ciphertext, payload[68:84]...)
	plaintext, err := cryptoutil.DecryptGCM(material[:16], material[16:], ciphertext, nil)
	if err != nil || len(plaintext) < 10 {
		return Location{}, fmt.Errorf("decrypt report: %w", errors.Join(ErrInvalidReport, err))
	}
	latitude := float64(int32(binary.BigEndian.Uint32(plaintext[:4]))) / 1e7
	longitude := float64(int32(binary.BigEndian.Uint32(plaintext[4:8]))) / 1e7
	status := plaintext[9]
	confidence := float64(status)
	if isApple {
		confidence = headerConfidence // Apple stores confidence in header, not ciphertext
	}
	return Location{
		Latitude: latitude, Longitude: longitude, Accuracy: float64(plaintext[8]), Timestamp: timestamp,
		Confidence: confidence, BatteryLevel: status >> 6, Status: status,
	}, nil
}

// Valid returns true when coordinates can be represented on Earth.
func (l Location) Valid() bool {
	return !math.IsNaN(l.Latitude) && !math.IsNaN(l.Longitude) && l.Latitude >= -90 && l.Latitude <= 90 && l.Longitude >= -180 && l.Longitude <= 180
}
