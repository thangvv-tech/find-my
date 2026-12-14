package reports

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/thangvv-tech/find-my-go/accessory"
	"github.com/thangvv-tech/find-my-go/account"
)

type headerProvider struct{}

func (headerProvider) Headers(context.Context) (http.Header, error) {
	h := http.Header{}
	h.Set("X-Apple-I-MD", "machine")
	return h, nil
}

func TestFetchSendsCredentialsAndOneSearchPerKey(t *testing.T) {
	private := make([]byte, 28)
	private[27] = 1
	source, err := accessory.NewFixed([]string{base64.StdEncoding.EncodeToString(private)})
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.Header.Get("Authorization") != "Basic "+base64.StdEncoding.EncodeToString([]byte("42:token")) {
			t.Fatal("invalid request credentials")
		}
		var body struct {
			ClientContext struct {
				ClientBundleIdentifier string `json:"clientBundleIdentifier"`
				Policy                 string `json:"policy"`
			} `json:"clientContext"`
			Fetch []struct {
				KeyType            int      `json:"keyType"`
				PrimaryIDs         []string `json:"primaryIds"`
				SecondaryIDs       []string `json:"secondaryIds"`
				StartDate          int64    `json:"startDate"`
				StartDateSecondary int64    `json:"startDateSecondary"`
				EndDate            int64    `json:"endDate"`
			} `json:"fetch"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Error(err)
			return
		}
		if body.ClientContext.ClientBundleIdentifier != "com.apple.icloud.searchpartyuseragent" || body.ClientContext.Policy != "foregroundClient" {
			t.Errorf("context=%+v", body.ClientContext)
		}
		if len(body.Fetch) != 1 {
			t.Errorf("fetch=%+v", body.Fetch)
		} else if entry := body.Fetch[0]; entry.KeyType != 1 || len(entry.PrimaryIDs) != 1 || len(entry.SecondaryIDs) != 0 || entry.StartDate != 1000 || entry.StartDateSecondary != 1000 || entry.EndDate != 2000 {
			t.Errorf("fetch entry=%+v", entry)
		}
		_, _ = w.Write([]byte(`{"acsnLocations":{"statusCode":"200","locationPayload":[]}}`))
	}))
	defer server.Close()
	a, err := account.Restore(account.Session{Email: "u@example.com", DSID: "42", SearchPartyToken: "token"}, headerProvider{}, account.WithHTTPClient(server.Client()))
	if err != nil {
		t.Fatal(err)
	}
	got, err := NewClient(a).WithFetchURL(server.URL).Fetch(context.Background(), source, time.Unix(1, 0), time.Unix(2, 0))
	if err != nil || len(got) != 0 {
		t.Fatalf("got=%+v err=%v", got, err)
	}
}
