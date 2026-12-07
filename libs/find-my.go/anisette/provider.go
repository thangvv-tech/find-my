// Package anisette provides Apple machine-identity request headers.
package anisette

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
)

// Provider obtains headers required by Apple's authentication services.
type Provider interface {
	Headers(context.Context) (http.Header, error)
}

// RemoteProvider obtains Anisette data from an Anisette-V3-compatible server.
type RemoteProvider struct {
	url    string
	client *http.Client
}

// NewRemoteProvider creates a remote provider. A nil client uses http.DefaultClient.
func NewRemoteProvider(baseURL string, client *http.Client) *RemoteProvider {
	if client == nil {
		client = http.DefaultClient
	}
	return &RemoteProvider{url: strings.TrimRight(baseURL, "/") + "/", client: client}
}

// Headers fetches normalized Anisette headers.
func (p *RemoteProvider) Headers(ctx context.Context) (http.Header, error) {
	if _, err := url.ParseRequestURI(p.url); err != nil {
		return nil, fmt.Errorf("invalid anisette URL: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, p.url, nil)
	if err != nil {
		return nil, fmt.Errorf("create anisette request: %w", err)
	}
	resp, err := p.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("fetch anisette headers: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
		return nil, fmt.Errorf("fetch anisette headers: unexpected status %d", resp.StatusCode)
	}
	var values map[string]string
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&values); err != nil {
		return nil, fmt.Errorf("decode anisette headers: %w", err)
	}
	headers := make(http.Header)
	for _, key := range []string{
		"User-Agent", "X-Apple-I-MD", "X-Apple-I-MD-M", "X-Apple-I-MD-LU", "X-Apple-I-SRL-NO",
		"X-Apple-I-Client-Time", "X-Apple-I-TimeZone", "X-Apple-Locale", "X-Mme-Device-Id",
	} {
		if value := values[key]; value != "" {
			headers.Set(key, value)
		}
	}
	headers.Set("X-Apple-I-MD-RINFO", first(values["X-Apple-I-MD-RINFO"], "17106176"))
	headers.Set("X-MMe-Client-Info", first(values["X-MMe-Client-Info"], values["X-Mme-Client-Info"]))
	headers.Set("loc", first(values["loc"], values["X-Apple-Locale"]))
	return headers, nil
}

func first(values ...string) string {
	for _, value := range values {
		if value != "" {
			return value
		}
	}
	return ""
}
