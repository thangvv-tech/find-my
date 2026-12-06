package accessory

import (
	"encoding/hex"
	"fmt"
	"os/exec"
	"regexp"
	"strings"
)

// KeychainBeaconStoreKey retrieves the BeaconStoreKey from macOS Keychain.
// Requires user approval on first call (macOS will prompt for password).
func KeychainBeaconStoreKey() ([]byte, error) {
	// Try -w flag first (returns raw hex, no prompt noise)
	out, err := exec.Command("/usr/bin/security", "find-generic-password", "-l", "BeaconStore", "-w").Output()
	if err == nil {
		h := strings.TrimSpace(string(out))
		if key, err := hex.DecodeString(h); err == nil {
			return key, nil
		}
	}
	// Fallback: parse verbose output
	out, err = exec.Command("/usr/bin/security", "find-generic-password", "-l", "BeaconStore").Output()
	if err != nil {
		return nil, fmt.Errorf("keychain BeaconStoreKey: %w", err)
	}
	m := regexp.MustCompile(`"gena"<blob>=0x([0-9A-Fa-f]+)`).FindSubmatch(out)
	if m == nil {
		return nil, fmt.Errorf("keychain BeaconStoreKey: gena field not found")
	}
	return hex.DecodeString(string(m[1]))
}
