package accessory

import (
	"crypto/elliptic"
	"encoding/base64"
	"testing"
	"time"
)

func TestNewFixedBuildsP224KeyPair(t *testing.T) {
	private := make([]byte, 28)
	private[27] = 1
	source, err := NewFixed([]string{base64.StdEncoding.EncodeToString(private)})
	if err != nil {
		t.Fatal(err)
	}
	keys, err := source.Keys(time.Now(), time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if len(keys) != 1 || keys[0].PublicKey.X == nil || !elliptic.P224().IsOnCurve(keys[0].PublicKey.X, keys[0].PublicKey.Y) {
		t.Fatalf("Keys() = %#v", keys)
	}
}

func TestFixedKeyAtRejectsNegativeIndex(t *testing.T) {
	private := make([]byte, 28)
	private[27] = 1
	source, err := NewFixed([]string{base64.StdEncoding.EncodeToString(private), base64.StdEncoding.EncodeToString(append(make([]byte, 27), 2))})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := source.KeyAt(-1); err == nil {
		t.Fatal("negative key index accepted")
	}
}

func TestNewFixedRejectsWrongPrivateKeyLength(t *testing.T) {
	_, err := NewFixed([]string{base64.StdEncoding.EncodeToString(make([]byte, 27))})
	if err == nil {
		t.Fatal("expected error")
	}
}

func TestRollingUsesSameKeysWithinInterval(t *testing.T) {
	master := make([]byte, 28)
	master[27] = 1
	source, err := NewRolling(master, bytes32(2), bytes32(3), time.Unix(0, 0), 15*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	at := time.Unix(1, 0)
	one, err := source.Keys(at, at)
	if err != nil {
		t.Fatal(err)
	}
	two, err := source.Keys(at.Add(time.Minute), at.Add(time.Minute))
	if err != nil {
		t.Fatal(err)
	}
	if one[0].PublicKey.X.Cmp(two[0].PublicKey.X) != 0 {
		t.Fatal("rolling primary key changed within interval")
	}
}

func TestRollingKeysCoverWindow(t *testing.T) {
	master := make([]byte, 28)
	master[27] = 1
	origin := time.Unix(1_700_000_000, 0)
	source, err := NewRolling(master, bytes32(2), bytes32(3), origin, 15*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	keys, err := source.Keys(origin, origin.Add(2*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if len(keys) != 11 { // 9 primary keys and two secondary candidates
		t.Fatalf("got %d keys, want 11", len(keys))
	}
	last, err := source.KeysAt(8)
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, key := range keys {
		if key.HashedAdvertisementKeyB64() == last[0].HashedAdvertisementKeyB64() {
			found = true
		}
	}
	if !found {
		t.Fatal("missing key for final interval")
	}
}

func TestRollingKeysAtLaterSecondaryPeriod(t *testing.T) {
	master := make([]byte, 28)
	master[27] = 1
	origin := time.Unix(1_700_000_000, 0)
	source, err := NewRolling(master, bytes32(2), bytes32(3), origin, 15*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	keys, err := source.Keys(origin.Add(95*15*time.Minute), origin.Add(97*15*time.Minute))
	if err != nil {
		t.Fatal(err)
	}
	for _, index := range []int{95, 96, 97} {
		active, err := source.KeysAt(index)
		if err != nil {
			t.Fatal(err)
		}
		for _, want := range active {
			found := false
			for _, got := range keys {
				if got.HashedAdvertisementKeyB64() == want.HashedAdvertisementKeyB64() {
					found = true
				}
			}
			if !found {
				t.Fatalf("missing %v key at index %d", want.Type, index)
			}
		}
	}
}

func TestRollingKeysIncludeBothSecondaryCandidates(t *testing.T) {
	master := make([]byte, 28)
	master[27] = 1
	origin := time.Unix(1_700_000_000, 0)
	source, err := NewRolling(master, bytes32(2), bytes32(3), origin, 15*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	keys, err := source.KeysAt(0)
	if err != nil {
		t.Fatal(err)
	}
	if len(keys) != 3 || keys[0].Type != Primary || keys[1].Type != Secondary || keys[2].Type != Secondary {
		t.Fatalf("KeysAt(0) types: %+v", keys)
	}
	if keys[1].HashedAdvertisementKeyB64() == keys[2].HashedAdvertisementKeyB64() {
		t.Fatal("secondary candidates are identical")
	}
}

func TestRollingKeysAtAcrossSecondaryBoundary(t *testing.T) {
	master := make([]byte, 28)
	master[27] = 1
	source, err := NewRolling(master, bytes32(2), bytes32(3), time.Unix(1_700_000_000, 0), 15*time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	at95, err := source.KeysAt(95)
	if err != nil {
		t.Fatal(err)
	}
	at96, err := source.KeysAt(96)
	if err != nil {
		t.Fatal(err)
	}
	if at95[1].HashedAdvertisementKeyB64() == at96[1].HashedAdvertisementKeyB64() {
		t.Fatal("secondary candidate must advance at index 96")
	}
}

func TestRollingKeysSubsecondInterval(t *testing.T) {
	master := make([]byte, 28)
	master[27] = 1
	origin := time.Unix(1_700_000_000, 0)
	source, err := NewRolling(master, bytes32(2), bytes32(3), origin, 500*time.Millisecond)
	if err != nil {
		t.Fatal(err)
	}
	keys, err := source.Keys(origin, origin.Add(time.Second))
	if err != nil || len(keys) != 5 {
		t.Fatalf("got %d keys, err %v; want 5 keys", len(keys), err)
	}
}

func bytes32(last byte) []byte {
	value := make([]byte, 32)
	value[31] = last
	return value
}
