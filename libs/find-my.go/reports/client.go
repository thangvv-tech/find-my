package reports

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/thangvv-tech/find-my-go/accessory"
	"github.com/thangvv-tech/find-my-go/account"
)

const defaultFetchURL = "https://gateway.icloud.com/findmyservice/v2/fetch"

// Client retrieves encrypted Search Party reports.
type Client struct {
	account  *account.Account
	fetchURL string
}

// NewClient creates a Search Party report client.
func NewClient(account *account.Account) *Client {
	return &Client{account: account, fetchURL: defaultFetchURL}
}

// WithFetchURL replaces the gateway URL, primarily for local tests.
func (c *Client) WithFetchURL(url string) *Client { c.fetchURL = url; return c }

// FetchLocation returns the most recent location for a key source.
// Returns nil, nil when no reports are found.
func (c *Client) FetchLocation(ctx context.Context, source accessory.KeySource, lookback time.Duration) (*Location, error) {
	to := time.Now()
	locs, err := c.Fetch(ctx, source, to.Add(-lookback), to)
	if err != nil || len(locs) == 0 {
		return nil, err
	}
	best := &locs[0]
	for i := range locs[1:] {
		if locs[i+1].Timestamp.After(best.Timestamp) {
			best = &locs[i+1]
		}
	}
	return best, nil
}

// FetchLocationHistory returns all locations for a key source in [from, to].
func (c *Client) FetchLocationHistory(ctx context.Context, source accessory.KeySource, from, to time.Time) ([]Location, error) {
	return c.Fetch(ctx, source, from, to)
}

// Fetch retrieves and decrypts reports for keys active in the requested period.
func (c *Client) Fetch(ctx context.Context, source accessory.KeySource, from, to time.Time) ([]Location, error) {
	if c.account == nil || source == nil || from.IsZero() || to.IsZero() || from.After(to) {
		return nil, fmt.Errorf("invalid report fetch parameters")
	}
	keys, err := source.Keys(from, to)
	if err != nil {
		return nil, fmt.Errorf("get report keys: %w", err)
	}
	dsid, token, err := c.account.SearchPartyCredentials()
	if err != nil {
		return nil, err
	}
	headers, err := c.account.AnisetteHeaders(ctx)
	if err != nil {
		return nil, fmt.Errorf("get anisette headers: %w", err)
	}
	locations := make([]Location, 0)
	for start := 0; start < len(keys); start += 290 {
		end := start + 290
		if end > len(keys) {
			end = len(keys)
		}
		batch := keys[start:end]
		byID := make(map[string]accessory.KeyPair, len(batch))
		primaryIDs, secondaryIDs := make([]string, 0, len(batch)), make([]string, 0)
		for _, key := range batch {
			id := key.HashedAdvertisementKeyB64()
			byID[id] = key
			if key.Type == accessory.Secondary {
				secondaryIDs = append(secondaryIDs, id)
			} else {
				primaryIDs = append(primaryIDs, id)
			}
		}
		items := []map[string]any{{
			"ownedDeviceIds": []string{}, "keyType": 1,
			"startDate": from.UnixMilli(), "startDateSecondary": from.UnixMilli(), "endDate": to.UnixMilli(),
			"primaryIds": primaryIDs, "secondaryIds": secondaryIDs,
		}}
		body, err := json.Marshal(map[string]any{"clientContext": map[string]string{
			"clientBundleIdentifier": "com.apple.icloud.searchpartyuseragent", "policy": "foregroundClient",
		}, "fetch": items})
		if err != nil {
			return nil, err
		}
		doRequest := func(d, t string) (int, []byte, error) {
			req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.fetchURL, bytes.NewReader(body))
			if err != nil {
				return 0, nil, err
			}
			req.Header = headers.Clone()
			req.Header.Set("Authorization", "Basic "+base64.StdEncoding.EncodeToString([]byte(d+":"+t)))
			req.Header.Set("Content-Type", "application/json")
			resp, err := c.account.HTTPClient().Do(req)
			if err != nil {
				return 0, nil, fmt.Errorf("fetch reports: %w", err)
			}
			b, readErr := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
			resp.Body.Close()
			return resp.StatusCode, b, readErr
		}

		// Retry up to 5 times on empty body (Apple server bug, mirrors FindMy.py).
		var statusCode int
		var data []byte
		for i := range 5 {
			statusCode, data, err = doRequest(dsid, token)
			if err != nil {
				return nil, err
			}
			if statusCode != 200 || strings.TrimSpace(string(data)) != "" {
				break
			}
			time.Sleep(time.Duration(2*(i+1)) * time.Second)
		}

		// 401: re-auth once then retry.
		if statusCode == 401 {
			if reErr := c.account.Reauth(ctx); reErr != nil {
				return nil, fmt.Errorf("fetch reports: reauth failed: %w", reErr)
			}
			dsid, token, err = c.account.SearchPartyCredentials()
			if err != nil {
				return nil, err
			}
			statusCode, data, err = doRequest(dsid, token)
			if err != nil {
				return nil, err
			}
		}

		if statusCode >= 400 {
			return nil, fmt.Errorf("fetch reports status %d", statusCode)
		}
		var decoded struct {
			AcsnLocations struct {
				StatusCode      string `json:"statusCode"`
				LocationPayload []struct {
					ID           string   `json:"id"`
					LocationInfo []string `json:"locationInfo"`
				} `json:"locationPayload"`
			} `json:"acsnLocations"`
		}
		if err := json.Unmarshal(data, &decoded); err != nil {
			return nil, fmt.Errorf("decode reports response: %w", err)
		}
		if decoded.AcsnLocations.StatusCode != "200" {
			return nil, fmt.Errorf("Apple report status %q", decoded.AcsnLocations.StatusCode)
		}
		for _, group := range decoded.AcsnLocations.LocationPayload {
			key, ok := byID[group.ID]
			if !ok {
				continue
			}
			for _, payload := range group.LocationInfo {
				location, err := Decode(payload, key)
				if err != nil {
					continue
				}
				locations = append(locations, location)
			}
		}
	}
	return locations, nil
}
