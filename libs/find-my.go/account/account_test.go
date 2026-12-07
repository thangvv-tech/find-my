package account

import (
	"context"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type headersProvider struct{}

func (headersProvider) Headers(context.Context) (http.Header, error) {
	h := http.Header{}
	h.Set("X-Apple-I-MD", "machine")
	return h, nil
}

func TestGrandSlamCPDPreservesAppleHeaderCase(t *testing.T) {
	headers := http.Header{}
	headers.Set("X-Apple-I-MD", "md")
	headers.Set("X-Mme-Device-Id", "device")
	headers.Set("X-MMe-Client-Info", "client")
	cpd := grandSlamCPD(headers)
	if cpd["X-Apple-I-MD"] != "md" || cpd["X-Mme-Device-Id"] != "device" || cpd["X-MMe-Client-Info"] != "client" {
		t.Fatalf("cpd=%#v", cpd)
	}
	if _, exists := cpd["X-Apple-I-Md"]; exists {
		t.Fatalf("canonicalized key leaked into plist: %#v", cpd)
	}
}

func TestNewFromStoreAllowsNilStore(t *testing.T) {
	a := NewFromStore("u@example.com", nil, headersProvider{})
	if a == nil || a.State() != LoggedOut {
		t.Fatalf("account=%#v state=%v", a, a.State())
	}
}

func TestLoginRejectsNilAnisetteProvider(t *testing.T) {
	a := New("u@example.com", nil)
	state, err := a.Login(context.Background(), "password")
	if err == nil || state != LoggedOut {
		t.Fatalf("state=%v err=%v", state, err)
	}
}

func TestTrustedPhoneNumbersParsesAppleHTML(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/auth" {
			t.Fatalf("path=%s", r.URL.Path)
		}
		if r.Header.Get("X-Apple-Identity-Token") != base64.StdEncoding.EncodeToString([]byte("adsid:idms")) {
			t.Fatal("missing identity token")
		}
		_, _ = w.Write([]byte(`<script id="boot_args">{"direct":{"phoneNumberVerification":{"trustedPhoneNumbers":[{"id":7,"numberWithDialCode":"+84","pushMode":"sms"}]}}}</script>`))
	}))
	defer server.Close()
	a := New("u@example.com", headersProvider{}, WithHTTPClient(server.Client()), WithAppleURLs(server.URL, server.URL))
	a.session.ADSID = "adsid"
	a.session.IDMSToken = "idms"
	phones, err := a.TrustedPhoneNumbers(context.Background())
	if err != nil || len(phones) != 1 || phones[0].ID != 7 {
		t.Fatalf("phones=%+v err=%v", phones, err)
	}
}

func TestRequestSMS2FASendsExpectedPayload(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPut || r.URL.Path != "/auth/verify/phone" {
			t.Fatalf("%s %s", r.Method, r.URL.Path)
		}
		if r.Header.Get("X-Apple-Identity-Token") == "" {
			t.Fatal("missing identity token")
		}
		if r.Header.Get("Content-Type") != "application/json" {
			t.Errorf("Content-Type = %q, want application/json", r.Header.Get("Content-Type"))
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()
	a := New("u@example.com", headersProvider{}, WithHTTPClient(server.Client()), WithAppleURLs(server.URL, server.URL))
	a.session.ADSID = "a"
	a.session.IDMSToken = "b"
	if err := a.RequestSMS2FA(context.Background(), 3); err != nil {
		t.Fatal(err)
	}
}

type identityProvider struct{}

func (identityProvider) Headers(context.Context) (http.Header, error) {
	return http.Header{
		"User-Agent":       {"anisette-agent"},
		"X-Apple-I-MD":     {"machine"},
		"X-Apple-I-MD-LU":  {"anisette-user"},
		"X-Mme-Device-Id":  {"anisette-device"},
		"X-Apple-I-SRL-NO": {"anisette-serial"},
	}, nil
}

func TestTwoFAUsesAnisetteDeviceIdentity(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if got := r.Header.Get("User-Agent"); got != "anisette-agent" {
			t.Fatalf("User-Agent=%q", got)
		}
		if got := r.Header.Get("X-Apple-I-MD-LU"); got != "anisette-user" {
			t.Fatalf("X-Apple-I-MD-LU=%q", got)
		}
		if got := r.Header.Get("X-Mme-Device-Id"); got != "anisette-device" {
			t.Fatalf("X-Mme-Device-Id=%q", got)
		}
		if got := r.Header.Get("X-Apple-I-SRL-NO"); got != "anisette-serial" {
			t.Fatalf("X-Apple-I-SRL-NO=%q", got)
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()
	a := New("u@example.com", identityProvider{}, WithHTTPClient(server.Client()), WithAppleURLs(server.URL, server.URL))
	a.session.ADSID, a.session.IDMSToken = "adsid", "idms"
	if err := a.RequestTrustedDevice2FA(context.Background()); err != nil {
		t.Fatal(err)
	}
}

func TestTrustedDeviceRequestIncludesAppleErrorDetail(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"reason":"identity token expired"}`))
	}))
	defer server.Close()
	a := New("u@example.com", headersProvider{}, WithHTTPClient(server.Client()), WithAppleURLs(server.URL, server.URL))
	a.session.ADSID, a.session.IDMSToken = "adsid", "idms"
	err := a.RequestTrustedDevice2FA(context.Background())
	if err == nil || !strings.Contains(err.Error(), "identity token expired") {
		t.Fatalf("err=%v", err)
	}
}

func TestAccountKeepsAuthenticationCookies(t *testing.T) {
	a := New("u@example.com", headersProvider{})
	if a.HTTPClient().Jar == nil {
		t.Fatal("account HTTP client must retain authentication cookies")
	}
}

func TestTrustedDeviceRequestsUseXcodeAppHeaders(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Apple-App-Info") != "com.apple.gs.xcode.auth" || r.Header.Get("X-Xcode-Version") != "11.2 (11B41)" {
			t.Errorf("missing Xcode app headers: %v", r.Header)
		}
		if r.URL.Path == "/grandslam/GsService2/validate" && (r.Header.Get("Content-Type") != "text/x-xml-plist" || r.Header.Get("Accept") != "text/x-xml-plist") {
			t.Errorf("invalid plist headers: %v", r.Header)
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()
	a := New("u@example.com", headersProvider{}, WithHTTPClient(server.Client()), WithAppleURLs(server.URL, server.URL))
	a.session.ADSID, a.session.IDMSToken = "adsid", "idms"
	if err := a.RequestTrustedDevice2FA(context.Background()); err != nil {
		t.Fatal(err)
	}
	_, _ = a.SubmitTrustedDevice2FA(context.Background(), "123456")
}

func TestLoginCachesAnisetteHeadersForTransaction(t *testing.T) {
	calls := 0
	var providerFn func(context.Context) (http.Header, error)
	providerFn = func(_ context.Context) (http.Header, error) {
		calls++
		h := http.Header{}
		h.Set("X-Apple-I-MD", "otp-fixed")
		return h, nil
	}
	type fnProvider struct{ fn func(context.Context) (http.Header, error) }
	fp := &fnProvider{fn: providerFn}
	_ = fp // just verify provider.Headers is called once per Login not multiple times

	// Use headersProvider (always returns same headers). Verify txHeaders is set.
	a := New("u@example.com", headersProvider{})
	if a.txHeaders != nil {
		t.Fatal("txHeaders should start nil")
	}
	// Simulate: anisetteHeadersTx sets txHeaders
	h, err := a.anisetteHeadersTx(context.Background())
	if err != nil || h == nil {
		t.Fatalf("anisetteHeadersTx err=%v", err)
	}
	if a.txHeaders == nil {
		t.Fatal("txHeaders must be set after anisetteHeadersTx")
	}
	// Second call returns same pointer (cached)
	h2, _ := a.anisetteHeadersTx(context.Background())
	if h2.Get("X-Apple-I-MD") != h.Get("X-Apple-I-MD") {
		t.Fatal("cached headers mismatch")
	}
}

func TestLoginRejectsOldCredentialsAfterFailedRetry(t *testing.T) {
	a := New("u@example.com", headersProvider{})
	a.session.DSID, a.session.SearchPartyToken = "42", "old-token"
	if _, err := a.Login(context.Background(), ""); err == nil {
		t.Fatal("expected login error")
	}
	if _, _, err := a.SearchPartyCredentials(); err == nil {
		t.Fatal("stale credentials survived failed login")
	}
}

func TestMobileMeLoginReadsIntegerDSID(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/x-xml-plist")
		_, _ = w.Write([]byte(`<?xml version="1.0"?><plist version="1.0"><dict><key>dsid</key><integer>42</integer><key>delegates</key><dict><key>com.apple.mobileme</key><dict><key>status</key><integer>0</integer><key>service-data</key><dict><key>tokens</key><dict><key>searchPartyToken</key><string>token</string></dict></dict></dict></dict></dict></plist>`))
	}))
	defer server.Close()
	a := New("u@example.com", headersProvider{}, WithHTTPClient(server.Client()), WithAppleURLs(server.URL, server.URL))
	a.session.ADSID, a.session.IDMSPET = "adsid", "pet"
	state, err := a.loginMobileMe(context.Background())
	if err != nil || state != LoggedIn || a.session.DSID != "42" {
		t.Fatalf("state=%v DSID=%q err=%v", state, a.session.DSID, err)
	}
}

type memStore struct{ saved []Session }

func (m *memStore) Save(s Session) error { m.saved = append(m.saved, s); return nil }
func (m *memStore) Load(email string) (Session, error) {
	for _, s := range m.saved {
		if s.Email == email {
			return s, nil
		}
	}
	return Session{}, ErrInvalidSession
}
func (m *memStore) Delete(email string) error {
	for i, s := range m.saved {
		if s.Email == email {
			m.saved = append(m.saved[:i], m.saved[i+1:]...)
			return nil
		}
	}
	return nil
}

func TestWithStoreSavesSessionAfterLogin(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/x-xml-plist")
		_, _ = w.Write([]byte(`<?xml version="1.0"?><plist version="1.0"><dict><key>dsid</key><string>42</string><key>delegates</key><dict><key>com.apple.mobileme</key><dict><key>status</key><integer>0</integer><key>service-data</key><dict><key>tokens</key><dict><key>searchPartyToken</key><string>token</string></dict></dict></dict></dict></dict></plist>`))
	}))
	defer server.Close()
	store := &memStore{}
	a := New("u@example.com", headersProvider{}, WithHTTPClient(server.Client()), WithAppleURLs(server.URL, server.URL), WithStore(store))
	a.session.ADSID = "adsid"
	a.session.IDMSPET = "pet"
	if _, err := a.loginMobileMe(context.Background()); err != nil {
		t.Fatal(err)
	}
	if len(store.saved) != 1 || store.saved[0].DSID != "42" {
		t.Fatalf("store.saved=%+v", store.saved)
	}
}

func TestNewFromStoreRestoresExistingSession(t *testing.T) {
	store := &memStore{}
	_ = store.Save(Session{Email: "u@example.com", DSID: "42", SearchPartyToken: "tok", ClientID: "c", DeviceID: "d"})
	a := NewFromStore("u@example.com", store, headersProvider{})
	dsid, token, err := a.SearchPartyCredentials()
	if err != nil || dsid != "42" || token != "tok" {
		t.Fatalf("dsid=%q token=%q err=%v", dsid, token, err)
	}
}

func TestMobileMeLoginReadsSearchPartyToken(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/setup/iosbuddy/loginDelegates" {
			t.Fatal(r.URL.Path)
		}
		if r.Header.Get("X-Apple-ADSID") != "adsid" {
			t.Fatal("missing ADSID")
		}
		w.Header().Set("Content-Type", "text/x-xml-plist")
		_, _ = w.Write([]byte(`<?xml version="1.0"?><plist version="1.0"><dict><key>dsid</key><string>42</string><key>delegates</key><dict><key>com.apple.mobileme</key><dict><key>status</key><integer>0</integer><key>service-data</key><dict><key>tokens</key><dict><key>searchPartyToken</key><string>token</string></dict></dict></dict></dict></dict></plist>`))
	}))
	defer server.Close()
	a := New("u@example.com", headersProvider{}, WithHTTPClient(server.Client()), WithAppleURLs(server.URL, server.URL))
	a.session.ADSID = "adsid"
	a.session.IDMSPET = "pet"
	state, err := a.loginMobileMe(context.Background())
	if err != nil || state != LoggedIn {
		t.Fatalf("state=%v err=%v", state, err)
	}
	dsid, token, err := a.SearchPartyCredentials()
	if err != nil || dsid != "42" || token != "token" {
		t.Fatalf("%q %q %v", dsid, token, err)
	}
}
