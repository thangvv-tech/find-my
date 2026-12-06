// Package ble implements Apple Find My BLE advertisement encoding and decoding.
package ble

import "errors"

// Apple manufacturer data constants.
const (
	CompanyID   uint16 = 0x004C
	TypeOffline byte   = 0x07 // unregistered / offline
	TypeOnline  byte   = 0x12 // registered / online
	PayloadLen  byte   = 0x19
	Hint        byte   = 0x00
	KeyLength          = 28
)

// Battery status byte values (top 2 bits of status field).
const (
	BatteryFull     byte = 0x10
	BatteryMedium   byte = 0x40
	BatteryLow      byte = 0x80
	BatteryCritical byte = 0xC0
)

var (
	ErrNoData        = errors.New("ble: no data")
	ErrTooShort      = errors.New("ble: data too short")
	ErrUnregistered  = errors.New("ble: unregistered device")
	ErrInvalidType   = errors.New("ble: invalid payload type")
	ErrInvalidLength = errors.New("ble: invalid payload length")
	ErrInvalidHint   = errors.New("ble: invalid hint")
)

// ManufacturerData is a parsed BLE manufacturer-specific advertisement element.
type ManufacturerData struct {
	CompanyID uint16
	Data      []byte
}

// ParseAdvertisement reconstructs the full 28-byte advertisement key from BLE
// manufacturer data and the 6-byte MAC address (little-endian, as returned by
// most BLE stacks).
//
// Layout: key[0..5] = mac reversed, key[6..27] = data[3..24].
// Returns the status byte and the 28-byte key.
func ParseAdvertisement(mac [6]byte, data []byte) (status byte, key []byte, err error) {
	if len(data) == 0 {
		return 0, nil, ErrNoData
	}
	switch data[0] {
	case TypeOnline:
		// ok
	case TypeOffline:
		return 0, nil, ErrUnregistered
	default:
		return 0, nil, ErrInvalidType
	}
	if len(data) < 27 {
		return 0, nil, ErrTooShort
	}
	if data[1] != PayloadLen {
		return 0, nil, ErrInvalidLength
	}
	if data[26] != Hint {
		return 0, nil, ErrInvalidHint
	}
	if data[25] > 3 {
		return 0, nil, ErrInvalidHint
	}
	status = data[2]
	k := make([]byte, KeyLength)
	k[0] = mac[5]&0x3F | data[25]<<6
	k[1], k[2], k[3], k[4], k[5] = mac[4], mac[3], mac[2], mac[1], mac[0]
	copy(k[6:], data[3:25])
	return status, k, nil
}

// NewAdvertisement builds the Apple manufacturer payload for a 28-byte advertisement key
// with BatteryFull status.
func NewAdvertisement(key []byte) (ManufacturerData, error) {
	return NewAdvertisementWithStatus(key, BatteryFull)
}

// NewAdvertisementWithStatus builds the payload with an explicit battery status byte.
func NewAdvertisementWithStatus(key []byte, status byte) (ManufacturerData, error) {
	if len(key) != KeyLength {
		return ManufacturerData{}, ErrInvalidLength
	}
	data := make([]byte, 0, 27)
	data = append(data, TypeOnline, PayloadLen)
	data = append(data, status)
	data = append(data, key[6:]...) // key bytes 6..27
	data = append(data, key[0]>>6)  // top 2 bits of key[0] as last byte before hint
	data = append(data, Hint)
	return ManufacturerData{CompanyID: CompanyID, Data: data}, nil
}

// MAC computes the 6-byte Bluetooth MAC address for a 28-byte advertisement key.
// Forces the two MSBs of key[0] to 1 (Random Static Address per BT spec).
// BLE MAC is stored little-endian: mac[0] = least-significant byte, mac[5] = most-significant.
// key[0] is the most-significant address byte, so it maps to mac[5].
func MAC(key []byte) ([6]byte, error) {
	if len(key) != KeyLength {
		return [6]byte{}, ErrInvalidLength
	}
	var mac [6]byte
	mac[5] = key[0] | 0b11000000
	mac[4] = key[1]
	mac[3] = key[2]
	mac[2] = key[3]
	mac[1] = key[4]
	mac[0] = key[5]
	return mac, nil
}

// SameKey compares two 28-byte advertisement keys, masking the top 2 bits of byte[0].
// This matches the BLE MAC construction where those bits are always forced to 1.
func SameKey(a, b []byte) bool {
	if len(a) != KeyLength || len(b) != KeyLength {
		return false
	}
	if a[0]&0x3F != b[0]&0x3F {
		return false
	}
	for i := 1; i < KeyLength; i++ {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

// BatteryString returns a human-readable battery level from a status byte.
func BatteryString(status byte) string {
	switch status & 0xC0 {
	case BatteryFull & 0xC0:
		return "full"
	case BatteryMedium & 0xC0:
		return "medium"
	case BatteryLow & 0xC0:
		return "low"
	case BatteryCritical & 0xC0:
		return "critical"
	default:
		return "unknown"
	}
}
