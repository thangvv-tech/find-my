package accessory

import (
	"crypto/aes"
	"crypto/cipher"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/thangvv-tech/find-my-go/internal/apple"
)

type plistKeyData struct {
	Key struct {
		Data []byte `plist:"data"`
	} `plist:"key"`
}

type devicePlist struct {
	PrivateKey            plistKeyData `plist:"privateKey"`
	SharedSecret          plistKeyData `plist:"sharedSecret"`
	SecondarySharedSecret plistKeyData `plist:"secondarySharedSecret"`
	SecureLocationsSecret plistKeyData `plist:"secureLocationsSharedSecret"`
	PairingDate           time.Time    `plist:"pairingDate"`
	Model                 string       `plist:"model"`
	Identifier            string       `plist:"identifier"`
	GroupIdentifier       string       `plist:"groupIdentifier"`
	SerialNumber          string       `plist:"serialNumber"`
	DeviceClass           string       `plist:"deviceClass"` // "iPhone", "iPad", "Mac", etc.
}

// AccessoryType distinguishes between hardware accessories and Apple devices.
type AccessoryType uint8

const (
	AccessoryTypeUnknown   AccessoryType = iota
	AccessoryTypeAirTag                  // uses secondarySharedSecret
	AccessoryTypeOpenHaystack            // fixed key, no rolling
	AccessoryTypeIDevice                 // iPhone/iPad/Mac — uses secureLocationsSharedSecret
)

// DecryptRecord decrypts an Apple searchpartyd .record file (AES-128-GCM).
// The encrypted format is a plist array: [nonce []byte, tag []byte, ciphertext []byte].
// key is the BeaconStoreKey from macOS Keychain.
func DecryptRecord(data, key []byte) ([]byte, error) {
	var parts [][]byte
	if err := apple.DecodePlist(data, &parts); err != nil {
		return nil, fmt.Errorf("parse record plist: %w", err)
	}
	if len(parts) != 3 {
		return nil, fmt.Errorf("record plist: expected 3 elements, got %d", len(parts))
	}
	nonce, tag, ciphertext := parts[0], parts[1], parts[2]
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, fmt.Errorf("record AES key: %w", err)
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, fmt.Errorf("record GCM: %w", err)
	}
	// GCM expects ciphertext+tag concatenated
	ct := append(append([]byte(nil), ciphertext...), tag...)
	plain, err := gcm.Open(nil, nonce, ct, nil)
	if err != nil {
		return nil, fmt.Errorf("decrypt record: %w", err)
	}
	return plain, nil
}

// RollingFromRecord decrypts and parses an Apple searchpartyd .record file.
func RollingFromRecord(data, key []byte) (RollingKeySource, error) {
	plain, err := DecryptRecord(data, key)
	if err != nil {
		return nil, err
	}
	return RollingFromPlist(plain)
}

// AccessoryInfo holds metadata alongside a RollingKeySource.
type AccessoryInfo struct {
	Source       RollingKeySource
	Type         AccessoryType
	Name         string
	Model        string
	Identifier   string
	SerialNumber string
	PairedAt     time.Time
}

// ExportedKey is the portable JSON representation of a rolling key — safe to store on a server.
type ExportedKey struct {
	Type         string `json:"type"`                   // "rolling"
	DeviceKind   string `json:"deviceKind,omitempty"`   // "airtag", "idevice", ""
	MasterKey    string `json:"masterKey"`              // base64, 28 bytes
	SKN          string `json:"skn"`                    // base64, 32 bytes (primary shared secret)
	SKS          string `json:"sks"`                    // base64, 32 bytes (secondary shared secret)
	PairedAt     string `json:"pairedAt"`               // RFC3339 UTC
	Name         string `json:"name,omitempty"`
	Model        string `json:"model,omitempty"`
	Identifier   string `json:"identifier,omitempty"`
	SerialNumber string `json:"serialNumber,omitempty"`
}

// listRecords scans a glob pattern for .record files, decrypts each, and returns AccessoryInfo list.
func listRecords(pattern string, key []byte, kind AccessoryType) ([]AccessoryInfo, error) {
	paths, err := filepath.Glob(pattern)
	if err != nil {
		return nil, err
	}
	var result []AccessoryInfo
	for _, path := range paths {
		data, err := os.ReadFile(path)
		if err != nil {
			continue
		}
		plain, err := DecryptRecord(data, key)
		if err != nil {
			continue
		}
		src, err := RollingFromPlist(plain)
		if err != nil {
			continue
		}
		var d devicePlist
		_ = apple.DecodePlist(plain, &d)
		result = append(result, AccessoryInfo{
			Source:       src,
			Type:         kind,
			Model:        d.Model,
			Identifier:   d.Identifier,
			SerialNumber: d.SerialNumber,
			PairedAt:     d.PairingDate.UTC(),
		})
	}
	return result, nil
}

// ListAccessories scans dir/OwnedBeacons/*.record and returns all decrypted AirTag accessories.
// key is the BeaconStoreKey from macOS Keychain (see KeychainBeaconStoreKey on macOS).
func ListAccessories(dir string, key []byte) ([]AccessoryInfo, error) {
	return listRecords(filepath.Join(dir, "OwnedBeacons", "*.record"), key, AccessoryTypeAirTag)
}

// ListDevices scans dir/OwnedDevices/*.record and returns iDevices (iPhone/iPad/Mac) with location sharing.
// key is the BeaconStoreKey from macOS Keychain.
func ListDevices(dir string, key []byte) ([]AccessoryInfo, error) {
	return listRecords(filepath.Join(dir, "OwnedDevices", "*.record"), key, AccessoryTypeIDevice)
}

// ListAll returns both accessories and iDevices combined.
func ListAll(dir string, key []byte) ([]AccessoryInfo, error) {
	accessories, err := ListAccessories(dir, key)
	if err != nil {
		return nil, err
	}
	devices, err := ListDevices(dir, key)
	if err != nil {
		return nil, err
	}
	return append(accessories, devices...), nil
}

// ExportAccessoryInfo serializes an AccessoryInfo to a portable ExportedKey.
func ExportAccessoryInfo(info AccessoryInfo) (ExportedKey, error) {
	r, ok := info.Source.(rolling)
	if !ok {
		return ExportedKey{}, fmt.Errorf("cannot export custom rolling key source")
	}
	kind := ""
	switch info.Type {
	case AccessoryTypeAirTag:
		kind = "airtag"
	case AccessoryTypeIDevice:
		kind = "idevice"
	}
	return ExportedKey{
		Type:         "rolling",
		DeviceKind:   kind,
		MasterKey:    base64.StdEncoding.EncodeToString(r.master),
		SKN:          base64.StdEncoding.EncodeToString(r.primary),
		SKS:          base64.StdEncoding.EncodeToString(r.secondary),
		PairedAt:     info.PairedAt.UTC().Format(time.RFC3339),
		Name:         info.Name,
		Model:        info.Model,
		Identifier:   info.Identifier,
		SerialNumber: info.SerialNumber,
	}, nil
}

// RollingFromExported restores a RollingKeySource from an ExportedKey.
func RollingFromExported(e ExportedKey) (RollingKeySource, error) {
	master, err := base64.StdEncoding.DecodeString(e.MasterKey)
	if err != nil {
		return nil, fmt.Errorf("decode masterKey: %w", err)
	}
	skn, err := base64.StdEncoding.DecodeString(e.SKN)
	if err != nil {
		return nil, fmt.Errorf("decode skn: %w", err)
	}
	sks, err := base64.StdEncoding.DecodeString(e.SKS)
	if err != nil {
		return nil, fmt.Errorf("decode sks: %w", err)
	}
	pairedAt, err := time.Parse(time.RFC3339, e.PairedAt)
	if err != nil {
		return nil, fmt.Errorf("parse pairedAt: %w", err)
	}
	return NewRolling(master, skn, sks, pairedAt, 15*time.Minute)
}

// ExportedKeysFromJSON parses a JSON array of ExportedKey (as written by `findmy-cli export`).
func ExportedKeysFromJSON(data []byte) ([]ExportedKey, error) {
	var keys []ExportedKey
	if err := json.Unmarshal(data, &keys); err != nil {
		return nil, fmt.Errorf("parse exported keys: %w", err)
	}
	return keys, nil
}

// RollingFromPlist loads a RollingKeySource from an Apple searchpartyd .plist file.
// Supports AirTag (secondarySharedSecret) and iDevice (secureLocationsSharedSecret).
func RollingFromPlist(data []byte) (RollingKeySource, error) {
	var d devicePlist
	if err := apple.DecodePlist(data, &d); err != nil {
		return nil, fmt.Errorf("parse device plist: %w", err)
	}
	master := d.PrivateKey.Key.Data
	if len(master) > privateKeySize {
		master = master[len(master)-privateKeySize:]
	}
	skn := d.SharedSecret.Key.Data
	sks := d.SecondarySharedSecret.Key.Data
	if len(sks) == 0 {
		sks = d.SecureLocationsSecret.Key.Data
	}
	if d.PairingDate.IsZero() {
		return nil, fmt.Errorf("plist missing pairingDate")
	}
	return NewRolling(master, skn, sks, d.PairingDate.UTC(), 15*time.Minute)
}
