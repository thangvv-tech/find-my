package accessory

import (
	"encoding/base64"
	"testing"
	"time"
)

// Minimal AirTag plist — matches structure from searchpartyd
var testAirTagPlist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>privateKey</key>
	<dict>
		<key>key</key>
		<dict>
			<key>data</key>
			<data>` + base64.StdEncoding.EncodeToString(append(make([]byte, 4), append(make([]byte, 24), 1)...)) + `</data>
		</dict>
	</dict>
	<key>sharedSecret</key>
	<dict>
		<key>key</key>
		<dict>
			<key>data</key>
			<data>` + base64.StdEncoding.EncodeToString(append(make([]byte, 31), 2)) + `</data>
		</dict>
	</dict>
	<key>secondarySharedSecret</key>
	<dict>
		<key>key</key>
		<dict>
			<key>data</key>
			<data>` + base64.StdEncoding.EncodeToString(append(make([]byte, 31), 3)) + `</data>
		</dict>
	</dict>
	<key>pairingDate</key>
	<date>2023-11-15T00:00:00Z</date>
	<key>model</key>
	<string>AirTag</string>
	<key>identifier</key>
	<string>AABBCCDD-1234-5678-9ABC-DEF012345678</string>
</dict>
</plist>`

type customRollingSource struct{}

func (customRollingSource) Keys(time.Time, time.Time) ([]KeyPair, error) { return nil, nil }
func (customRollingSource) KeysAt(int) ([]KeyPair, error)                { return nil, nil }

func TestExportAccessoryInfoRejectsCustomSource(t *testing.T) {
	_, err := ExportAccessoryInfo(AccessoryInfo{Source: customRollingSource{}})
	if err == nil {
		t.Fatal("expected error")
	}
}

func TestRollingFromPlistParsesAirTag(t *testing.T) {
	src, err := RollingFromPlist([]byte(testAirTagPlist))
	if err != nil {
		t.Fatal(err)
	}
	if src == nil {
		t.Fatal("nil source")
	}
	origin := time.Date(2023, 11, 15, 0, 0, 0, 0, time.UTC)
	keys, err := src.Keys(origin, origin.Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if len(keys) == 0 {
		t.Fatal("no keys derived from plist")
	}
}

func TestRollingFromPlistOriginIsPairingDate(t *testing.T) {
	src, err := RollingFromPlist([]byte(testAirTagPlist))
	if err != nil {
		t.Fatal(err)
	}
	// Keys before pairing date must be empty
	before := time.Date(2023, 11, 14, 0, 0, 0, 0, time.UTC)
	keys, err := src.Keys(before, before.Add(time.Minute))
	if err == nil && len(keys) != 0 {
		t.Fatalf("expected no keys before pairing date, got %d", len(keys))
	}
}
