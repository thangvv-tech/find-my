package keygen_test

import (
	"encoding/base64"
	"os"
	"path/filepath"
	"testing"

	"github.com/thangvv-tech/find-my-go/keygen"
)

func TestGeneratePrivateKeys(t *testing.T) {
	keys, err := keygen.GeneratePrivateKeys(5)
	if err != nil || len(keys) != 5 {
		t.Fatalf("got %d keys, err %v", len(keys), err)
	}
	for _, k := range keys {
		b, err := base64.StdEncoding.DecodeString(k)
		if err != nil || len(b) != 28 {
			t.Fatalf("bad key %q", k)
		}
	}
}

func TestBuildKeyfileBuffer(t *testing.T) {
	keys, _ := keygen.GeneratePrivateKeys(3)
	buf, err := keygen.BuildKeyfileBuffer(keys)
	if err != nil {
		t.Fatal(err)
	}
	if len(buf) != 1+28*3 || buf[0] != 3 {
		t.Fatalf("bad keyfile: len=%d first=%d", len(buf), buf[0])
	}
}

func TestGenerateKeys(t *testing.T) {
	dir := t.TempDir()
	res, err := keygen.GenerateKeys(keygen.Options{Count: 2, Prefix: "TEST", OutputDir: dir})
	if err != nil {
		t.Fatal(err)
	}
	if res.Count != 2 || res.Prefix != "TEST" {
		t.Fatalf("unexpected result: %+v", res)
	}
	for _, name := range []string{"TEST_keyfile", "TEST.keys", "TEST_keys.yaml", "TEST_devices.json"} {
		if _, err := os.Stat(dir + "/" + name); err != nil {
			t.Fatalf("missing file %s", name)
		}
	}
}

func TestGenerateKeysRestrictsPrivateKeyFiles(t *testing.T) {
	dir := t.TempDir()
	if _, err := keygen.GenerateKeys(keygen.Options{Count: 1, Prefix: "TEST", OutputDir: dir}); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"TEST.keys", "TEST_devices.json"} {
		info, err := os.Stat(filepath.Join(dir, name))
		if err != nil {
			t.Fatal(err)
		}
		if info.Mode().Perm() != 0o600 {
			t.Fatalf("%s permissions: %o, want 600", name, info.Mode().Perm())
		}
	}
}

func TestGenerateKeysRejectsUnsafePrefix(t *testing.T) {
	for _, prefix := range []string{"../secret", "sub/file", "..", "."} {
		if _, err := keygen.GenerateKeys(keygen.Options{Count: 1, Prefix: prefix, OutputDir: t.TempDir()}); err == nil {
			t.Fatalf("accepted unsafe prefix %q", prefix)
		}
	}
}

func TestGenerateKeysDoesNotOverwriteExistingPrivateKey(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "TEST.keys")
	if err := os.WriteFile(path, []byte("original"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := keygen.GenerateKeys(keygen.Options{Count: 1, Prefix: "TEST", OutputDir: dir}); err == nil {
		t.Fatal("expected error for existing file")
	}
	got, err := os.ReadFile(path)
	if err != nil || string(got) != "original" {
		t.Fatalf("existing private key overwritten: %q, %v", got, err)
	}
}

func TestGenerateKeysDoesNotFollowExistingSymlink(t *testing.T) {
	dir := t.TempDir()
	external := filepath.Join(t.TempDir(), "outside")
	if err := os.WriteFile(external, []byte("original"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(external, filepath.Join(dir, "TEST.keys")); err != nil {
		t.Fatal(err)
	}
	if _, err := keygen.GenerateKeys(keygen.Options{Count: 1, Prefix: "TEST", OutputDir: dir}); err == nil {
		t.Fatal("expected error for existing symlink")
	}
	got, err := os.ReadFile(external)
	if err != nil || string(got) != "original" {
		t.Fatalf("external file changed: %q, %v", got, err)
	}
}

func TestBuildKeyfileBufferRejectsOversizedCount(t *testing.T) {
	if _, err := keygen.BuildKeyfileBuffer(make([]string, 256)); err == nil {
		t.Fatal("expected error for key count exceeding byte capacity")
	}
}
