package account

import (
	"errors"
	"os"
	"testing"
)

func TestFileStoreRoundTripUsesPrivateMode(t *testing.T) {
	store := FileStore{Dir: t.TempDir()}
	want := Session{Email: "u@example.com", DSID: "1", SearchPartyToken: "secret"}

	if err := store.Save(want); err != nil {
		t.Fatal(err)
	}
	got, err := store.Load(want.Email)
	if err != nil {
		t.Fatal(err)
	}
	if got != want {
		t.Fatalf("Load() = %#v, want %#v", got, want)
	}

	info, err := os.Stat(store.path(want.Email))
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("mode = %o, want 600", info.Mode().Perm())
	}
}

func TestFileStoreRejectsMissingEmail(t *testing.T) {
	err := (FileStore{Dir: t.TempDir()}).Save(Session{})
	if !errors.Is(err, ErrInvalidSession) {
		t.Fatalf("error = %v, want ErrInvalidSession", err)
	}
}

func TestFileStoreLoadReturnsNotExist(t *testing.T) {
	_, err := (FileStore{Dir: t.TempDir()}).Load("u@example.com")
	if !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("error = %v, want os.ErrNotExist", err)
	}
}
