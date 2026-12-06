package cryptoutil

import (
	"bytes"
	"encoding/hex"
	"testing"
)

func TestX963MatchesSHA256Vector(t *testing.T) {
	got := X963([]byte("shared"), []byte("info"), 32)
	want, err := hex.DecodeString("8b4bba5a51fea1b036b59d23ee5c7dea3d28f23d70a2c0bc5c5e44336ef7f0b1")
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, want) {
		t.Fatalf("X963() = %x, want %x", got, want)
	}
}

func TestX963RejectsNegativeLength(t *testing.T) {
	if got := X963([]byte("shared"), nil, -1); got != nil {
		t.Fatalf("X963() = %x, want nil", got)
	}
}
