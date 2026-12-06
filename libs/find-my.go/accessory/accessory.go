// Package accessory provides Search Party fixed and rolling key sources.
package accessory

import (
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"math/big"
	"time"

	"github.com/thangvv-tech/find-my-go/internal/cryptoutil"
)

const privateKeySize = 28

var p224Order, _ = new(big.Int).SetString("ffffffffffffffffffffffffffff16a2e0b8f03e13dd29455c5c2a3d", 16)

// KeyType identifies a rolling key purpose.
type KeyType uint8

const (
	Unknown KeyType = iota
	Primary
	Secondary
)

// PublicKey is a P-224 public key.
type PublicKey struct {
	X *big.Int
	Y *big.Int
}

// KeyPair contains a private P-224 scalar and public point.
type KeyPair struct {
	private [privateKeySize]byte
	advKey  [privateKeySize]byte // cached x-coordinate, computed once at construction
	PublicKey
	Type KeyType
	Name string
}

// PrivateKey returns a copy of private scalar bytes.
func (k KeyPair) PrivateKey() []byte { c := k.private; return c[:] }

// PrivateKeyB64 returns the base64-encoded private key.
func (k KeyPair) PrivateKeyB64() string { return base64.StdEncoding.EncodeToString(k.private[:]) }

// AdvertisementKey returns fixed-width x-coordinate bytes (no allocation).
func (k KeyPair) AdvertisementKey() []byte { c := k.advKey; return c[:] }

// AdvertisementKeyB64 returns the base64-encoded advertisement key.
func (k KeyPair) AdvertisementKeyB64() string {
	return base64.StdEncoding.EncodeToString(k.advKey[:])
}

// HashedAdvertisementKey returns SHA-256 of AdvertisementKey.
func (k KeyPair) HashedAdvertisementKey() []byte {
	digest := sha256.Sum256(k.advKey[:])
	return digest[:]
}

// HashedAdvertisementKeyB64 returns the base64-encoded SHA-256 of AdvertisementKey.
func (k KeyPair) HashedAdvertisementKeyB64() string {
	digest := sha256.Sum256(k.advKey[:])
	return base64.StdEncoding.EncodeToString(digest[:])
}

// SharedSecret performs P-224 ECDH with an uncompressed public key.
func (k KeyPair) SharedSecret(public []byte) ([]byte, error) {
	if len(public) != 57 || public[0] != 4 {
		return nil, fmt.Errorf("invalid P-224 public key")
	}
	x := new(big.Int).SetBytes(public[1:29])
	y := new(big.Int).SetBytes(public[29:])
	curve := elliptic.P224()
	if !curve.IsOnCurve(x, y) {
		return nil, fmt.Errorf("P-224 public key is not on curve")
	}
	shared, _ := curve.ScalarMult(x, y, k.private[:])
	return padded(shared, privateKeySize), nil
}

// PublicBytes returns the uncompressed P-224 public point.
func (k KeyPair) PublicBytes() []byte {
	result := make([]byte, 57)
	result[0] = 4
	k.X.FillBytes(result[1:29])
	k.Y.FillBytes(result[29:])
	return result
}

// KeySource supplies keys usable in a requested report window.
type KeySource interface {
	Keys(from, to time.Time) ([]KeyPair, error)
}

// FixedKeySource is a KeySource backed by a static list of keys.
// KeyAt cycles through keys by index modulo len (mirrors JS FixedRollingKeyPairAccessory.keysAt).
type FixedKeySource interface {
	KeySource
	KeyAt(index int) (KeyPair, error)
}

// RollingKeySource is a KeySource backed by Apple's pairing-secret derivation.
// KeysAt returns [primary, secondary] at a given integer index (mirrors JS FindMyAccessory.keysAt).
type RollingKeySource interface {
	KeySource
	KeysAt(index int) ([]KeyPair, error)
}

type fixed struct{ keys []KeyPair }

// NewFixed creates a FixedKeySource from base64-encoded 28-byte P-224 private scalars.
func NewFixed(encoded []string) (FixedKeySource, error) {
	keys := make([]KeyPair, 0, len(encoded))
	for _, value := range encoded {
		private, err := base64.StdEncoding.DecodeString(value)
		if err != nil {
			return nil, fmt.Errorf("decode fixed private key: %w", err)
		}
		key, err := newKeyPair(private, Unknown)
		if err != nil {
			return nil, err
		}
		keys = append(keys, key)
	}
	return fixed{keys: keys}, nil
}

func (f fixed) Keys(_, _ time.Time) ([]KeyPair, error) {
	return append([]KeyPair(nil), f.keys...), nil
}

func (f fixed) KeyAt(index int) (KeyPair, error) {
	if len(f.keys) == 0 || index < 0 {
		return KeyPair{}, fmt.Errorf("invalid fixed key index")
	}
	return f.keys[index%len(f.keys)], nil
}

type rolling struct {
	master, primary, secondary []byte
	origin                     time.Time
	interval                   time.Duration
}

// NewRolling creates a source whose index zero starts at origin.
func NewRolling(master, primary, secondary []byte, origin time.Time, interval time.Duration) (RollingKeySource, error) {
	if len(master) != privateKeySize || len(primary) != 32 || len(secondary) != 32 || origin.IsZero() || interval <= 0 {
		return nil, fmt.Errorf("invalid rolling key material")
	}
	if _, err := newKeyPair(master, Unknown); err != nil {
		return nil, fmt.Errorf("invalid rolling master key: %w", err)
	}
	return rolling{append([]byte(nil), master...), append([]byte(nil), primary...), append([]byte(nil), secondary...), origin, interval}, nil
}

func (r rolling) KeysAt(index int) ([]KeyPair, error) {
	if index < 0 || index > 100_000 {
		return nil, fmt.Errorf("rolling index out of range")
	}
	return r.deriveAt(index)
}

func (r rolling) Keys(from, to time.Time) ([]KeyPair, error) {
	if from.IsZero() || to.IsZero() || from.After(to) || to.Before(r.origin) {
		return nil, fmt.Errorf("invalid rolling key window")
	}
	if from.Before(r.origin) {
		from = r.origin
	}
	start := int(from.Sub(r.origin) / r.interval)
	end := int(to.Sub(r.origin) / r.interval)
	if end > 100_000 {
		return nil, fmt.Errorf("rolling index out of range")
	}
	keys := make([]KeyPair, 0, end-start+2)
	seen := make(map[string]bool, end-start+2)
	primary := append([]byte(nil), r.primary...)
	secondary := append([]byte(nil), r.secondary...)
	for index := 0; index <= end; index++ {
		if index >= start {
			firstSecondary := append([]byte(nil), secondary...)
			firstSecondary = cryptoutil.X963(firstSecondary, []byte("update"), 32)
			secondSecondary := cryptoutil.X963(firstSecondary, []byte("update"), 32)
			for _, entry := range []struct {
				secret []byte
				kind   KeyType
			}{{primary, Primary}, {firstSecondary, Secondary}, {secondSecondary, Secondary}} {
				key, err := newKeyPair(derivePairingSecret(r.master, entry.secret), entry.kind)
				if err != nil {
					return nil, err
				}
				id := key.HashedAdvertisementKeyB64()
				if !seen[id] {
					keys = append(keys, key)
					seen[id] = true
				}
			}
		}
		primary = cryptoutil.X963(primary, []byte("update"), 32)
		if (index+1)%96 == 0 {
			secondary = cryptoutil.X963(secondary, []byte("update"), 32)
		}
	}
	return keys, nil
}

func (r rolling) deriveAt(index int) ([]KeyPair, error) {
	primary := append([]byte(nil), r.primary...)
	secondary := append([]byte(nil), r.secondary...)
	update := []byte("update")
	for i := 0; i < index; i++ {
		primary = cryptoutil.X963(primary, update, 32)
		if (i+1)%96 == 0 {
			secondary = cryptoutil.X963(secondary, update, 32)
		}
	}
	first, err := newKeyPair(derivePairingSecret(r.master, primary), Primary)
	if err != nil {
		return nil, err
	}
	secondary = cryptoutil.X963(secondary, update, 32)
	second, err := newKeyPair(derivePairingSecret(r.master, secondary), Secondary)
	if err != nil {
		return nil, err
	}
	secondary = cryptoutil.X963(secondary, update, 32)
	third, err := newKeyPair(derivePairingSecret(r.master, secondary), Secondary)
	if err != nil {
		return nil, err
	}
	return []KeyPair{first, second, third}, nil
}

func derivePairingSecret(private, shared []byte) []byte {
	derivation := cryptoutil.X963(shared, []byte("diversify"), 72)
	u := new(big.Int).SetBytes(derivation[:36])
	u.Mod(u, new(big.Int).Sub(p224Order, big.NewInt(1)))
	u.Add(u, big.NewInt(1))
	v := new(big.Int).SetBytes(derivation[36:])
	v.Mod(v, new(big.Int).Sub(p224Order, big.NewInt(1)))
	v.Add(v, big.NewInt(1))
	value := new(big.Int).Mul(u, new(big.Int).SetBytes(private))
	value.Add(value, v)
	value.Mod(value, p224Order)
	return padded(value, privateKeySize)
}

func newKeyPair(private []byte, keyType KeyType) (KeyPair, error) {
	if len(private) != privateKeySize {
		return KeyPair{}, fmt.Errorf("private key must be 28 bytes")
	}
	scalar := new(big.Int).SetBytes(private)
	if scalar.Sign() <= 0 || scalar.Cmp(p224Order) >= 0 {
		return KeyPair{}, fmt.Errorf("private key is outside P-224 order")
	}
	x, y := elliptic.P224().ScalarBaseMult(private)
	kp := KeyPair{PublicKey: PublicKey{X: x, Y: y}, Type: keyType}
	copy(kp.private[:], private)
	x.FillBytes(kp.advKey[:])
	return kp, nil
}

func padded(value *big.Int, size int) []byte {
	result := make([]byte, size)
	value.FillBytes(result)
	return result
}

// NewKeyPair creates a KeyPair from a 28-byte P-224 private scalar.
func NewKeyPair(private []byte) (KeyPair, error) {
	return newKeyPair(private, Unknown)
}

// FromB64 creates a KeyPair from a base64-encoded 28-byte private scalar.
func FromB64(encoded string) (KeyPair, error) {
	private, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return KeyPair{}, fmt.Errorf("decode private key: %w", err)
	}
	return newKeyPair(private, Unknown)
}

// RandomKeyPair generates a random P-224 KeyPair.
func RandomKeyPair() (KeyPair, error) {
	var private [privateKeySize]byte
	for {
		if _, err := rand.Read(private[:]); err != nil {
			return KeyPair{}, err
		}
		kp, err := newKeyPair(private[:], Unknown)
		if err == nil {
			return kp, nil
		}
	}
}

// MacAddress returns the Bluetooth MAC address for this KeyPair.
// The first byte forces the two MSBs to 1 (Random Static Address per BT spec).
func (k KeyPair) MacAddress() string {
	a := k.advKey
	return fmt.Sprintf("%02X:%02X:%02X:%02X:%02X:%02X",
		a[0]|0b11000000, a[1], a[2], a[3], a[4], a[5])
}
