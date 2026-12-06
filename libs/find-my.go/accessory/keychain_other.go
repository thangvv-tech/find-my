//go:build !darwin

package accessory

import "fmt"

// KeychainBeaconStoreKey is only supported on macOS.
func KeychainBeaconStoreKey() ([]byte, error) {
	return nil, fmt.Errorf("KeychainBeaconStoreKey is only supported on macOS")
}
