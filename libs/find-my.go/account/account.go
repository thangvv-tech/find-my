package account

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"os"
	"regexp"
	"strings"

	"github.com/thangvv-tech/find-my-go/anisette"
	"github.com/thangvv-tech/find-my-go/internal/apple"
)

const defaultGSAURL = "https://gsa.apple.com"
const defaultSetupURL = "https://setup.icloud.com"

// LoginState is current Apple authentication state.
type LoginState uint8

const (
	LoggedOut LoginState = iota
	TwoFactorRequired
	Authenticated
	LoggedIn
)

// PhoneNumber is a trusted Apple phone number usable for SMS verification.
type PhoneNumber struct {
	ID                 int    `json:"id"`
	NumberWithDialCode string `json:"numberWithDialCode"`
	PushMode           string `json:"pushMode"`
}

// Option configures Account.
type Option func(*Account)

// WithHTTPClient uses client for all Apple requests.
func WithHTTPClient(client *http.Client) Option {
	return func(a *Account) {
		if client != nil {
			a.client = client
			ensureCookieJar(a.client)
		}
	}
}

// WithStore attaches a Store so the account auto-saves after each successful login.
func WithStore(store Store) Option {
	return func(a *Account) {
		if store != nil {
			a.store = store
		}
	}
}

// WithAppleURLs replaces Apple endpoint roots, mainly for httptest.
func WithAppleURLs(gsaURL, setupURL string) Option {
	return func(a *Account) {
		a.gsaURL, a.setupURL = strings.TrimRight(gsaURL, "/"), strings.TrimRight(setupURL, "/")
	}
}

// Account owns authenticated Apple session state.
type Account struct {
	email            string
	provider         anisette.Provider
	client           *http.Client
	gsaURL, setupURL string
	session          Session
	password         string
	store            Store
}

var debugAuth = os.Getenv("FINDMY_DEBUG") != ""

// debugf prints sanitized auth diagnostics; never pass secrets.
func debugf(format string, args ...any) {
	if debugAuth {
		fmt.Fprintf(os.Stderr, "[findmy] "+format+"\n", args...)
	}
}

func ensureCookieJar(client *http.Client) {
	if client.Jar == nil {
		client.Jar, _ = cookiejar.New(nil)
	}
}

// New creates a logged-out account.
func New(email string, provider anisette.Provider, options ...Option) *Account {
	a := &Account{email: email, provider: provider, client: &http.Client{Transport: http.DefaultTransport}, gsaURL: defaultGSAURL, setupURL: defaultSetupURL, session: Session{Email: email, ClientID: randomID(), DeviceID: randomID()}}
	ensureCookieJar(a.client)
	for _, option := range options {
		option(a)
	}
	return a
}

// NewFromStore loads an existing session from store for email, or creates a fresh logged-out account.
// Always attaches the store so future logins are saved automatically.
func NewFromStore(email string, store Store, provider anisette.Provider, options ...Option) *Account {
	if store == nil {
		return New(email, provider, options...)
	}
	options = append([]Option{WithStore(store)}, options...)
	a := New(email, provider, options...)
	if sess, err := store.Load(email); err == nil {
		a.session = sess
	}
	return a
}

// Restore creates an account from a saved session.
func Restore(session Session, provider anisette.Provider, options ...Option) (*Account, error) {
	if session.Email == "" || session.DSID == "" || session.SearchPartyToken == "" {
		return nil, fmt.Errorf("restore account: %w", ErrInvalidSession)
	}
	a := New(session.Email, provider, options...)
	a.session = session
	return a, nil
}

// Session returns a copy of current persistable session.
func (a *Account) Session() (Session, error) {
	if a.session.Email == "" {
		return Session{}, ErrInvalidSession
	}
	return a.session, nil
}

// Email returns account email.
func (a *Account) Email() string { return a.email }

// State returns the current login state without making any network requests.
func (a *Account) State() LoginState {
	if a.session.SearchPartyToken != "" && a.session.DSID != "" {
		return LoggedIn
	}
	if a.session.ADSID != "" {
		return TwoFactorRequired
	}
	return LoggedOut
}

// SearchPartyCredentials returns DSID and Search Party token for an authenticated account.
func (a *Account) SearchPartyCredentials() (string, string, error) {
	if a.session.DSID == "" || a.session.SearchPartyToken == "" {
		return "", "", ErrUnauthorized
	}
	return a.session.DSID, a.session.SearchPartyToken, nil
}

// AnisetteHeaders retrieves current machine headers for Search Party requests.
func (a *Account) AnisetteHeaders(ctx context.Context) (http.Header, error) {
	if a.provider == nil {
		return nil, fmt.Errorf("anisette provider is required")
	}
	return a.provider.Headers(ctx)
}

// HTTPClient returns configured client for protocol clients.
func (a *Account) HTTPClient() *http.Client { return a.client }

// Login performs GrandSlam SRP then MobileMe login unless 2FA is required.
func (a *Account) Login(ctx context.Context, password string) (LoginState, error) {
	if a.provider == nil {
		return LoggedOut, fmt.Errorf("anisette provider is required")
	}
	a.session.DSID, a.session.SearchPartyToken = "", ""
	a.session.ADSID, a.session.IDMSToken, a.session.IDMSPET = "", "", ""
	a.password = ""
	if a.email == "" || password == "" {
		return LoggedOut, fmt.Errorf("email and password are required")
	}
	a.password = password
	defer func() {
		if a.session.SearchPartyToken != "" {
			a.password = ""
		}
	}()
	state, err := a.authenticate(ctx, password)
	if err != nil || state == TwoFactorRequired {
		return state, err
	}
	return a.loginMobileMe(ctx)
}

func (a *Account) authenticate(ctx context.Context, password string) (LoginState, error) {
	srp, err := apple.NewSRPClient()
	if err != nil {
		return LoggedOut, fmt.Errorf("create SRP client: %w", err)
	}
	first, err := a.grandSlam(ctx, map[string]any{"A2k": srp.Public(), "u": a.email, "ps": []string{"s2k", "s2k_fo"}, "o": "init"})
	if err != nil {
		return LoggedOut, err
	}
	if err := statusError(first); err != nil {
		return LoggedOut, err
	}
	protocol, _ := first["sp"].(string)
	if protocol != "s2k" && protocol != "s2k_fo" {
		return LoggedOut, fmt.Errorf("unsupported SRP protocol")
	}
	salt, ok1 := first["s"].([]byte)
	server, ok2 := first["B"].([]byte)
	iterations, ok3 := asInt(first["i"])
	challenge, ok4 := first["c"].(string)
	if !ok1 || !ok2 || !ok3 || !ok4 {
		return LoggedOut, fmt.Errorf("invalid SRP challenge")
	}
	derived := passwordKey(password, salt, iterations, protocol)
	proof, key, err := srp.Proof(a.email, derived, salt, server)
	if err != nil {
		return LoggedOut, fmt.Errorf("SRP proof: %w", err)
	}
	second, err := a.grandSlam(ctx, map[string]any{"c": challenge, "M1": proof, "u": a.email, "o": "complete"})
	if err != nil {
		return LoggedOut, err
	}
	if err := statusError(second); err != nil {
		return LoggedOut, err
	}
	spd, ok := second["spd"].([]byte)
	if !ok {
		return LoggedOut, fmt.Errorf("missing secure payload")
	}
	plaintext, err := decryptSPD(key, spd)
	if err != nil {
		return LoggedOut, fmt.Errorf("decrypt secure payload: %w", err)
	}
	var secure map[string]any
	if err := apple.DecodePlist(plaintext, &secure); err != nil {
		return LoggedOut, err
	}
	a.session.ADSID, _ = secure["adsid"].(string)
	a.session.IDMSToken, _ = secure["GsIdmsToken"].(string)
	authType := statusString(second, "au")
	debugf("SRP complete: au=%q GsIdmsToken=%t", authType, a.session.IDMSToken != "")
	if needsSecondFactor(authType) {
		return TwoFactorRequired, ErrTwoFactorRequired
	}
	if authType != "" {
		return LoggedOut, fmt.Errorf("unsupported Apple authentication state")
	}
	if tokens, ok := secure["t"].(map[string]any); ok {
		if pet, ok := tokens["com.apple.gs.idms.pet"].(map[string]any); ok {
			a.session.IDMSPET, _ = pet["token"].(string)
		}
	}
	if a.session.ADSID == "" || a.session.IDMSPET == "" {
		return LoggedOut, fmt.Errorf("invalid secure payload")
	}
	return Authenticated, nil
}

// needsSecondFactor mirrors find-my.js and FindMy.py: only Status.au signals 2FA.
func needsSecondFactor(au string) bool {
	return au == "secondaryAuth" || au == "trustedDeviceSecondaryAuth"
}

func grandSlamCPD(headers http.Header) map[string]any {
	cpd := map[string]any{"bootstrap": true, "icscrec": true, "pbe": false, "prkgen": true, "svct": "iCloud"}
	for _, key := range []string{
		"X-Apple-I-MD", "X-Apple-I-MD-M", "X-Apple-I-MD-LU", "X-Apple-I-SRL-NO",
		"X-Apple-I-Client-Time", "X-Apple-I-TimeZone", "X-Apple-Locale", "X-Mme-Device-Id",
		"X-Apple-I-MD-RINFO", "X-MMe-Client-Info", "loc",
	} {
		if value := headers.Get(key); value != "" {
			cpd[key] = value
		}
	}
	return cpd
}

func (a *Account) grandSlam(ctx context.Context, parameters map[string]any) (map[string]any, error) {
	headers, err := a.AnisetteHeaders(ctx)
	if err != nil {
		return nil, fmt.Errorf("get anisette headers: %w", err)
	}
	cpd := grandSlamCPD(headers)
	body, err := apple.EncodePlist(map[string]any{"Header": map[string]any{"Version": "1.0.1"}, "Request": merge(map[string]any{"cpd": cpd}, parameters)})
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, a.gsaURL+"/grandslam/GsService2", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "text/x-xml-plist")
	req.Header.Set("Accept", "*/*")
	req.Header.Set("User-Agent", headers.Get("User-Agent"))
	req.Header.Set("X-MMe-Client-Info", headers.Get("X-MMe-Client-Info"))
	response, err := a.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("GrandSlam request: %w", err)
	}
	defer response.Body.Close()
	debugf("GrandSlam o=%v: HTTP %d", parameters["o"], response.StatusCode)
	if response.StatusCode >= 400 {
		payload, _ := io.ReadAll(io.LimitReader(response.Body, 64<<10))
		debugf("GrandSlam error body: %d bytes, content-type=%q", len(payload), response.Header.Get("Content-Type"))
		var envelope map[string]map[string]any
		if apple.DecodePlist(payload, &envelope) == nil {
			if status := envelope["Response"]["Status"]; status != nil {
				return nil, fmt.Errorf("GrandSlam status %d: %v", response.StatusCode, status)
			}
		}
		return nil, fmt.Errorf("GrandSlam status %d: %w", response.StatusCode, ErrUnauthorized)
	}
	var envelope map[string]map[string]any
	if err := apple.DecodePlist(readLimit(response.Body), &envelope); err != nil {
		return nil, err
	}
	return envelope["Response"], nil
}

// RequestTrustedDevice2FA triggers verification prompt on trusted devices.
func (a *Account) RequestTrustedDevice2FA(ctx context.Context) error {
	_, err := a.twoFA(ctx, http.MethodGet, "/auth/verify/trusteddevice", nil, http.Header{"Content-Type": {"text/x-xml-plist"}, "Accept": {"text/x-xml-plist"}})
	return err
}

// SubmitTrustedDevice2FA validates a trusted device code and finalizes login.
func (a *Account) SubmitTrustedDevice2FA(ctx context.Context, code string) (LoginState, error) {
	if strings.TrimSpace(code) == "" {
		return TwoFactorRequired, fmt.Errorf("verification code is required")
	}
	_, err := a.twoFA(ctx, http.MethodGet, "/grandslam/GsService2/validate", nil, http.Header{"security-code": {code}, "Content-Type": {"text/x-xml-plist"}, "Accept": {"text/x-xml-plist"}})
	if err != nil {
		return TwoFactorRequired, err
	}
	return a.finishAfter2FA(ctx)
}

// TrustedPhoneNumbers returns available SMS recipients.
func (a *Account) TrustedPhoneNumbers(ctx context.Context) ([]PhoneNumber, error) {
	data, err := a.twoFA(ctx, http.MethodGet, "/auth", nil, nil)
	if err != nil {
		return nil, err
	}
	var page map[string]any
	if err := jsonUnmarshal(data, &page); err == nil {
		return phoneNumbers(page), nil
	}
	match := bootArgsPattern.FindSubmatch(data)
	if len(match) != 2 || jsonUnmarshal(match[1], &page) != nil {
		return nil, fmt.Errorf("Apple auth page has unsupported format")
	}
	return phoneNumbers(page), nil
}

// RequestSMS2FA requests a code for phone ID.
func (a *Account) RequestSMS2FA(ctx context.Context, phoneID int) error {
	_, err := a.twoFA(ctx, http.MethodPut, "/auth/verify/phone", map[string]any{"phoneNumber": map[string]int{"id": phoneID}, "mode": "sms"}, nil)
	return err
}

// SubmitSMS2FA validates a code then finalizes login.
func (a *Account) SubmitSMS2FA(ctx context.Context, phoneID int, code string) (LoginState, error) {
	if strings.TrimSpace(code) == "" {
		return TwoFactorRequired, fmt.Errorf("verification code is required")
	}
	_, err := a.twoFA(ctx, http.MethodPost, "/auth/verify/phone/securitycode", map[string]any{"phoneNumber": map[string]int{"id": phoneID}, "securityCode": map[string]string{"code": code}, "mode": "sms"}, nil)
	if err != nil {
		return TwoFactorRequired, err
	}
	return a.finishAfter2FA(ctx)
}

func (a *Account) finishAfter2FA(ctx context.Context) (LoginState, error) {
	if a.session.IDMSToken == "" || a.password == "" {
		return TwoFactorRequired, ErrTwoFactorRequired
	}
	state, err := a.authenticate(ctx, a.password)
	if err != nil || state != Authenticated {
		return state, err
	}
	state, err = a.loginMobileMe(ctx)
	if err == nil {
		a.password = ""
	}
	return state, err
}

// Reauth re-runs SRP + MobileMe using the saved password to refresh expired Search Party credentials.
// Called automatically by the reports client on 401. Returns ErrUnauthorized if no password is cached.
func (a *Account) Reauth(ctx context.Context) error {
	if a.password == "" {
		return fmt.Errorf("no cached credentials for reauth: %w", ErrUnauthorized)
	}
	state, err := a.authenticate(ctx, a.password)
	if err != nil || state != Authenticated {
		return err
	}
	_, err = a.loginMobileMe(ctx)
	return err
}

// RetryMobileMe retries MobileMe login after the user has tapped Allow on the device approval popup.
// Call this only after Login returns ErrDeviceApprovalRequired.
func (a *Account) RetryMobileMe(ctx context.Context) (LoginState, error) {
	return a.loginMobileMe(ctx)
}

// SubmitDeviceApprovalCode validates the 6-digit code shown on a trusted device (new-device sign-in flow)
// and retries MobileMe login using the existing session tokens — without redoing SRP.
// Call this only after Login returns ErrDeviceApprovalRequired.
func (a *Account) SubmitDeviceApprovalCode(ctx context.Context, code string) (LoginState, error) {
	if strings.TrimSpace(code) == "" {
		return LoggedOut, fmt.Errorf("verification code is required")
	}
	_, err := a.twoFA(ctx, http.MethodGet, "/grandslam/GsService2/validate", nil, http.Header{
		"security-code": {code},
		"Content-Type":  {"text/x-xml-plist"},
		"Accept":        {"text/x-xml-plist"},
	})
	if err != nil {
		return LoggedOut, err
	}
	return a.loginMobileMe(ctx)
}

func (a *Account) twoFA(ctx context.Context, method, path string, body any, extra http.Header) ([]byte, error) {
	if a.session.ADSID == "" || a.session.IDMSToken == "" {
		return nil, ErrTwoFactorRequired
	}
	headers, err := a.AnisetteHeaders(ctx)
	if err != nil {
		return nil, err
	}
	var reader io.Reader
	if body != nil {
		encoded, e := jsonMarshal(body)
		if e != nil {
			return nil, e
		}
		reader = bytes.NewReader(encoded)
	}
	req, err := http.NewRequestWithContext(ctx, method, a.gsaURL+path, reader)
	if err != nil {
		return nil, err
	}
	req.Header = headers.Clone()
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if req.Header.Get("User-Agent") == "" {
		req.Header.Set("User-Agent", "Xcode")
	}
	req.Header.Set("Accept-Language", "en-us")
	req.Header.Set("X-Apple-App-Info", "com.apple.gs.xcode.auth")
	req.Header.Set("X-Xcode-Version", "11.2 (11B41)")
	req.Header.Set("X-Apple-Identity-Token", base64.StdEncoding.EncodeToString([]byte(a.session.ADSID+":"+a.session.IDMSToken)))
	for k, v := range extra {
		req.Header[k] = v
	}
	response, err := a.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	data := readLimit(response.Body)
	debugf("2FA %s %s: HTTP %d", method, path, response.StatusCode)
	if response.StatusCode >= 400 {
		detail := strings.TrimSpace(string(data))
		if detail == "" {
			return nil, fmt.Errorf("two-factor request rejected with status %d: %w", response.StatusCode, ErrUnauthorized)
		}
		return nil, fmt.Errorf("two-factor request rejected with status %d: %s: %w", response.StatusCode, detail, ErrUnauthorized)
	}
	return data, nil
}

func (a *Account) loginMobileMe(ctx context.Context) (LoginState, error) {
	if a.session.IDMSPET == "" {
		return Authenticated, fmt.Errorf("missing MobileMe token")
	}
	headers, err := a.AnisetteHeaders(ctx)
	if err != nil {
		return Authenticated, err
	}
	body, err := apple.EncodePlist(map[string]any{"apple-id": a.email, "delegates": map[string]any{"com.apple.mobileme": map[string]any{}}, "password": a.session.IDMSPET, "client-id": a.session.ClientID})
	if err != nil {
		return Authenticated, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, a.setupURL+"/setup/iosbuddy/loginDelegates", bytes.NewReader(body))
	if err != nil {
		return Authenticated, err
	}
	req.Header = headers.Clone()
	req.Header.Set("Content-Type", "text/x-xml-plist")
	req.Header.Set("X-Apple-ADSID", a.session.ADSID)
	req.Header.Set("User-Agent", "com.apple.iCloudHelper/282 CFNetwork/1408.0.4 Darwin/22.5.0")
	req.Header.Set("X-Mme-Client-Info", "<MacBookPro18,3> <Mac OS X;13.4.1;22F8> <com.apple.AOSKit/282 (com.apple.accountsd/113)>")
	req.Header.Set("Authorization", "Basic "+base64.StdEncoding.EncodeToString([]byte(a.email+":"+a.session.IDMSPET)))
	response, err := a.client.Do(req)
	if err != nil {
		return Authenticated, err
	}
	defer response.Body.Close()
	var decoded map[string]any
	if err := apple.DecodePlist(readLimit(response.Body), &decoded); err != nil {
		return Authenticated, err
	}
	delegates, _ := decoded["delegates"].(map[string]any)
	mobile, _ := delegates["com.apple.mobileme"].(map[string]any)
	debugf("MobileMe: HTTP %d top-status=%v mobileme-status=%v status-message=%q", response.StatusCode, decoded["status"], mobile["status"], statusMessage(decoded, mobile))
	if status, ok := asInt(mobile["status"]); ok && status != 0 {
		return Authenticated, fmt.Errorf("MobileMe login rejected (%d): %s", status, statusMessage(mobile, decoded))
	}
	if status, ok := asInt(decoded["status"]); ok && status != 0 {
		if status == 1 {
			msg := statusMessage(decoded, mobile)
			// Apple is waiting for the user to approve the new-device sign-in notification.
			return Authenticated, fmt.Errorf("%w: %s", ErrDeviceApprovalRequired, msg)
		}
		return Authenticated, fmt.Errorf("MobileMe login rejected (%d): %s", status, statusMessage(decoded, mobile))
	}
	service, _ := mobile["service-data"].(map[string]any)
	tokens, _ := service["tokens"].(map[string]any)
	a.session.SearchPartyToken, _ = tokens["searchPartyToken"].(string)
	switch dsid := decoded["dsid"].(type) {
	case string:
		a.session.DSID = dsid
	case int, int64, uint64:
		a.session.DSID = fmt.Sprint(dsid)
	}
	if a.session.DSID == "" || a.session.SearchPartyToken == "" {
		return Authenticated, fmt.Errorf("missing Search Party token")
	}
	if a.store != nil {
		_ = a.store.Save(a.session) // best-effort; login still succeeds if store fails
	}
	return LoggedIn, nil
}

func passwordKey(password string, salt []byte, iterations int, protocol string) []byte {
	data := sha256.Sum256([]byte(password))
	input := data[:]
	if protocol == "s2k_fo" {
		input = []byte(fmt.Sprintf("%x", data))
	}
	return pbkdf2(input, salt, iterations, 32)
}
func pbkdf2(password, salt []byte, iterations, length int) []byte {
	result := make([]byte, 0, length)
	for block := uint32(1); len(result) < length; block++ {
		mac := hmac.New(sha256.New, password)
		mac.Write(salt)
		mac.Write([]byte{byte(block >> 24), byte(block >> 16), byte(block >> 8), byte(block)})
		u := mac.Sum(nil)
		out := append([]byte(nil), u...)
		for i := 1; i < iterations; i++ {
			mac = hmac.New(sha256.New, password)
			mac.Write(u)
			u = mac.Sum(nil)
			for j := range out {
				out[j] ^= u[j]
			}
		}
		result = append(result, out...)
	}
	return result[:length]
}
func decryptSPD(key, data []byte) ([]byte, error) {
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte("extra data key:"))
	aesKey := mac.Sum(nil)
	mac = hmac.New(sha256.New, key)
	mac.Write([]byte("extra data iv:"))
	iv := mac.Sum(nil)[:16]
	block, err := aes.NewCipher(aesKey)
	if err != nil {
		return nil, err
	}
	if len(data)%aes.BlockSize != 0 {
		return nil, errors.New("invalid AES-CBC size")
	}
	out := make([]byte, len(data))
	cipher.NewCBCDecrypter(block, iv).CryptBlocks(out, data)
	if len(out) == 0 || int(out[len(out)-1]) > aes.BlockSize {
		return nil, errors.New("invalid AES-CBC padding")
	}
	padding := int(out[len(out)-1])
	for _, value := range out[len(out)-padding:] {
		if int(value) != padding {
			return nil, errors.New("invalid AES-CBC padding")
		}
	}
	return bytes.TrimRight(out[:len(out)-padding], "\x00"), nil
}
func randomID() string {
	value := make([]byte, 16)
	if _, err := rand.Read(value); err != nil {
		return ""
	}
	return fmt.Sprintf("%x-%x-%x-%x-%x", value[:4], value[4:6], value[6:8], value[8:10], value[10:])
}
func readLimit(r io.Reader) []byte               { data, _ := io.ReadAll(io.LimitReader(r, 4<<20)); return data }
func jsonMarshal(value any) ([]byte, error)      { return json.Marshal(value) }
func jsonUnmarshal(data []byte, value any) error { return json.Unmarshal(data, value) }

var bootArgsPattern = regexp.MustCompile(`(?is)"boot_args".*?>\s*({.*?})\s*</script>`)

func phoneNumbers(value map[string]any) []PhoneNumber {
	paths := []map[string]any{value}
	if direct, ok := value["direct"].(map[string]any); ok {
		paths = append(paths, direct)
	}
	for _, path := range paths {
		if verification, ok := path["phoneNumberVerification"].(map[string]any); ok {
			paths = append(paths, verification)
		}
		if verification, ok := path["stepVerification"].(map[string]any); ok {
			paths = append(paths, verification)
		}
	}
	for _, path := range paths {
		if raw, ok := path["trustedPhoneNumbers"].([]any); ok {
			result := make([]PhoneNumber, 0, len(raw))
			for _, item := range raw {
				encoded, err := json.Marshal(item)
				if err == nil {
					var phone PhoneNumber
					if json.Unmarshal(encoded, &phone) == nil {
						result = append(result, phone)
					}
				}
			}
			return result
		}
	}
	return nil
}
func merge(a, b map[string]any) map[string]any {
	for k, v := range b {
		a[k] = v
	}
	return a
}
func asInt(v any) (int, bool) {
	switch x := v.(type) {
	case int:
		return x, true
	case uint64:
		return int(x), true
	case int64:
		return int(x), true
	case uint:
		return int(x), true
	default:
		return 0, false
	}
}
func statusString(v map[string]any, key string) string {
	status, _ := v["Status"].(map[string]any)
	s, _ := status[key].(string)
	return s
}
func statusMessage(values ...map[string]any) string {
	for _, value := range values {
		if message, ok := value["status-message"].(string); ok && message != "" {
			return message
		}
	}
	return "no status message"
}

func statusError(v map[string]any) error {
	status, _ := v["Status"].(map[string]any)
	if ec, ok := asInt(status["ec"]); ok && ec != 0 {
		if message, ok := status["em"].(string); ok && message != "" {
			return fmt.Errorf("Apple authentication failed (%d): %s", ec, message)
		}
		return fmt.Errorf("Apple authentication failed (%d)", ec)
	}
	return nil
}
