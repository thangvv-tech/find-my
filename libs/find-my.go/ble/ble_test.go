package ble_test

import (
	"bytes"
	"testing"

	"github.com/thangvv-tech/find-my-go/ble"
)

var testKey = func() []byte {
	k := make([]byte, 28)
	for i := range k {
		k[i] = byte(i + 1)
	}
	return k
}()

func TestRoundTrip(t *testing.T) {
	adv, err := ble.NewAdvertisement(testKey)
	if err != nil {
		t.Fatal(err)
	}
	if adv.CompanyID != ble.CompanyID {
		t.Fatalf("bad company ID: %04X", adv.CompanyID)
	}

	mac, err := ble.MAC(testKey)
	if err != nil {
		t.Fatal(err)
	}
	status, key, err := ble.ParseAdvertisement(mac, adv.Data)
	if err != nil {
		t.Fatal(err)
	}
	if status != ble.BatteryFull {
		t.Fatalf("bad status: %02X", status)
	}
	if !bytes.Equal(key, testKey) {
		t.Fatalf("key mismatch:\ngot  %x\nwant %x", key, testKey)
	}
}

func TestSameKey(t *testing.T) {
	a := make([]byte, 28)
	b := make([]byte, 28)
	copy(a, testKey)
	copy(b, testKey)
	b[0] |= 0b11000000 // force top 2 bits
	if !ble.SameKey(a, b) {
		t.Fatal("SameKey should mask top 2 bits")
	}
}

func TestAdvertisementRejectsWrongKeyLength(t *testing.T) {
	if _, err := ble.NewAdvertisement(make([]byte, 6)); err == nil {
		t.Fatal("expected error for short advertisement key")
	}
	if _, err := ble.MAC(make([]byte, 5)); err == nil {
		t.Fatal("expected error for short MAC key")
	}
}

func TestBatteryString(t *testing.T) {
	cases := map[byte]string{
		ble.BatteryFull:     "full",
		ble.BatteryMedium:   "medium",
		ble.BatteryLow:      "low",
		ble.BatteryCritical: "critical",
	}
	for status, want := range cases {
		if got := ble.BatteryString(status); got != want {
			t.Fatalf("BatteryString(%02X) = %q, want %q", status, got, want)
		}
	}
}

func TestParseErrors(t *testing.T) {
	mac, err := ble.MAC(testKey)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := ble.ParseAdvertisement(mac, nil); err != ble.ErrNoData {
		t.Fatal("expected ErrNoData")
	}
	if _, _, err := ble.ParseAdvertisement(mac, []byte{ble.TypeOffline}); err != ble.ErrUnregistered {
		t.Fatal("expected ErrUnregistered")
	}
	if _, _, err := ble.ParseAdvertisement(mac, []byte{0xFF}); err != ble.ErrInvalidType {
		t.Fatal("expected ErrInvalidType")
	}
}
