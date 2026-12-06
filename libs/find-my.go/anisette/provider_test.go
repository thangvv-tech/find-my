package anisette

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestRemoteProviderHeaders(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			t.Fatalf("path = %q, want /", r.URL.Path)
		}
		_ = json.NewEncoder(w).Encode(map[string]string{
			"X-Apple-I-MD":      "md",
			"X-Apple-I-MD-M":    "mdm",
			"X-MMe-Client-Info": "client",
			"X-Apple-Locale":    "en_US",
		})
	}))
	defer server.Close()

	headers, err := NewRemoteProvider(server.URL, server.Client()).Headers(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if got := headers.Get("X-Apple-I-MD"); got != "md" {
		t.Fatalf("X-Apple-I-MD = %q, want md", got)
	}
	if got := headers.Get("X-Mme-Client-Info"); got != "client" {
		t.Fatalf("X-Mme-Client-Info = %q, want client", got)
	}
	if got := headers.Get("loc"); got != "en_US" {
		t.Fatalf("loc = %q, want en_US", got)
	}
}

func TestRemoteProviderRejectsUnexpectedResponse(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadGateway)
	}))
	defer server.Close()

	_, err := NewRemoteProvider(server.URL, server.Client()).Headers(context.Background())
	if err == nil {
		t.Fatal("expected error")
	}
}
