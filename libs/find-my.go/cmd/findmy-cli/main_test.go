package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/thangvv-tech/find-my-go/reports"
)

func TestDefaultSessionDirUsesUserConfigDirectory(t *testing.T) {
	dir, err := defaultSessionDir()
	if err != nil {
		t.Fatal(err)
	}
	if filepath.Base(dir) != "sessions" || filepath.Base(filepath.Dir(dir)) != "find-my-go" {
		t.Fatalf("unexpected session dir %q", dir)
	}
}

func TestWritePrivateFileRestrictsExistingFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "accessories.json")
	if err := os.WriteFile(path, []byte("old"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := writePrivateFile(path, []byte("secret")); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("permissions=%#o, want 0600", info.Mode().Perm())
	}
	data, err := os.ReadFile(path)
	if err != nil || string(data) != "secret" {
		t.Fatalf("data=%q err=%v", data, err)
	}
}

func TestLoadSourcesAcceptsOpenHaystackArray(t *testing.T) {
	path := filepath.Join(t.TempDir(), "keys.json")
	key := make([]byte, 28)
	key[27] = 1
	if err := os.WriteFile(path, mustJSON(t, []string{base64.StdEncoding.EncodeToString(key)}), 0o600); err != nil {
		t.Fatal(err)
	}
	sources, err := loadSources(nil, path)
	if err != nil || len(sources) != 1 {
		t.Fatalf("sources=%v err=%v", sources, err)
	}
}

func TestRenderLocationsJSONEmpty(t *testing.T) {
	var buf bytes.Buffer
	origStdout := os.Stdout
	r, w, _ := os.Pipe()
	os.Stdout = w
	err := renderLocations("json", nil)
	w.Close()
	os.Stdout = origStdout
	buf.ReadFrom(r)
	if err != nil || !strings.Contains(buf.String(), "[]") {
		t.Fatalf("output=%q err=%v", buf.String(), err)
	}
}

func TestRenderLocationsTextIncludesLocation(t *testing.T) {
	var buf bytes.Buffer
	origStdout := os.Stdout
	r, w, _ := os.Pipe()
	os.Stdout = w
	err := renderLocations("text", []reports.Location{
		{Timestamp: time.Unix(1, 0), Latitude: 10.5, Longitude: 20.5, Accuracy: 4, Confidence: 1, BatteryLevel: 2},
	})
	w.Close()
	os.Stdout = origStdout
	buf.ReadFrom(r)
	if err != nil || !strings.Contains(buf.String(), "10.5") {
		t.Fatalf("output=%q err=%v", buf.String(), err)
	}
}

func TestFindBase64KeysExtractsFromNested(t *testing.T) {
	key := make([]byte, 28)
	key[27] = 1
	encoded := base64.StdEncoding.EncodeToString(key)
	got := findBase64Keys(map[string]any{"nested": []any{encoded}})
	if len(got) != 1 || got[0] != encoded {
		t.Fatalf("got=%v", got)
	}
}

func mustJSON(t *testing.T, value any) []byte {
	t.Helper()
	data, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	return data
}
