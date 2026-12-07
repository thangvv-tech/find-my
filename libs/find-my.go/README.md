# find-my-go

Go library implementing Apple's **Find My Search Party** protocol — authenticate as an Apple ID, derive rolling P-224 advertisement keys, and fetch + decrypt encrypted location reports from Apple's servers.

Works with AirTags, OpenHaystack/Macless custom accessories, and iDevices (iPhone/iPad/Mac) that share their location.

```bash
go get github.com/thangvv-tech/find-my-go
```

---

## Supported device types

Apple Find My có ba loại thiết bị hoạt động theo cơ chế **hoàn toàn khác nhau**. Hiểu rõ sự khác biệt này rất quan trọng vì nó ảnh hưởng đến cách bạn lấy key, cách lấy vị trí, và tính năng nào có sẵn.

### 1. AirTag (và accessory bên thứ ba tương thích)

**Là gì:** Thiết bị phần cứng Apple bán rời — gắn vào đồ vật để tìm kiếm.

**Cơ chế hoạt động:**
- AirTag phát BLE advertisement liên tục, **15 phút đổi key một lần** (rolling key)
- Bất kỳ iPhone/Mac nào đi qua trong vùng phủ sóng BLE (~10m) đều tự động scan, mã hóa vị trí của mình bằng public key của AirTag, và upload báo cáo익ẩn danh lên Apple
- Chủ AirTag dùng private key để giải mã báo cáo đó

**Key cần có:** `masterKey` (28 bytes) + `skn` (primary shared secret, 32 bytes) + `sks` (secondary shared secret, 32 bytes) + `pairingDate`

**Nguồn lấy key:**
- macOS: `~/Library/com.apple.icloud.searchpartyd/OwnedBeacons/*.record` → `ListAccessories()`
- Sau đó `export` ra JSON → dùng trên server

**Độ trễ vị trí:** Phụ thuộc vào mật độ người dùng Apple xung quanh — từ vài phút đến vài giờ ở nơi vắng.

**Độ chính xác:** GPS của người báo cáo (~5–10m thành phố, kém hơn vùng nông thôn).

**Battery:** Có trường `BatteryLevel` trong `Location` (0–100, approximate).

---

### 2. OpenHaystack / Macless custom accessories

**Là gì:** Thiết bị DIY (ESP32, nRF51, Arduino, …) chạy firmware mã nguồn mở, giả lập protocol của AirTag để tham gia mạng Find My.

**Cơ chế hoạt động:**
- Giống AirTag nhưng dùng **fixed key** (không rolling) hoặc rolling theo lịch tự định nghĩa
- Không phải thiết bị Apple chính hãng → không có `pairingDate`, không có plist trong searchpartyd
- Key được tạo bằng `keygen` trong thư viện này, nạp thẳng vào firmware

**Key cần có:** Chỉ cần private key 28 bytes (base64) — không cần master/skn/sks

**Nguồn lấy key:**
- Từ file JSON xuất bởi `keygen` hoặc OpenHaystack app
- Hoặc truyền thẳng `--key <base64>` vào CLI

**Giới hạn:**
- Fixed key → nếu key bị lộ, ai cũng có thể track thiết bị
- Không có trường `BatteryLevel` (firmware không encode)
- Apple có thể chặn trong tương lai (đang hoạt động tốt hiện tại)

---

### 3. iDevice (iPhone / iPad / Mac / Apple Watch)

**Là gì:** Thiết bị Apple chính chủ của bạn hoặc người trong Family Sharing chia sẻ vị trí.

**Cơ chế hoạt động:**
- iDevice có GPS thực → **tự báo cáo vị trí của mình** lên Apple, không phụ thuộc người khác scan BLE
- Dùng `secureLocationsSharedSecret` thay vì `secondarySharedSecret` trong plist
- Vẫn dùng cùng rolling key mechanism và cùng endpoint fetch với AirTag

**Key cần có:** Giống AirTag — `masterKey` + `skn` + `sks` + `pairingDate`, nhưng lấy từ `OwnedDevices/*.record` thay vì `OwnedBeacons/*.record`

**Nguồn lấy key:**
- macOS: `~/Library/com.apple.icloud.searchpartyd/OwnedDevices/*.record` → `ListDevices()`
- Sau đó `export` ra JSON → dùng trên server

**Ưu điểm so với AirTag:**
- Vị trí realtime hơn (tự báo cáo, không phụ thuộc người xung quanh)
- Chính xác hơn (GPS thực của thiết bị)
- Có thể lấy vị trí kể cả ở nơi không có người dùng Apple nào xung quanh

**Giới hạn:**
- Chỉ hoạt động khi thiết bị bật và có kết nối mạng
- Người dùng phải bật "Share My Location" trong Find My settings

---

### So sánh nhanh

| | AirTag | OpenHaystack | iDevice |
|---|---|---|---|
| **Key type** | Rolling (15 phút) | Fixed hoặc custom rolling | Rolling (15 phút) |
| **Key source** | `OwnedBeacons/*.record` | JSON file / `--key` flag | `OwnedDevices/*.record` |
| **Go type** | `AccessoryTypeAirTag` | `AccessoryTypeOpenHaystack` | `AccessoryTypeIDevice` |
| **Vị trí do ai cung cấp** | iPhone xung quanh | iPhone xung quanh | Chính thiết bị |
| **Realtime** | Không (phụ thuộc crowd) | Không (phụ thuộc crowd) | Gần realtime |
| **GPS chính xác** | Của người báo cáo | Của người báo cáo | GPS thực |
| **Battery field** | ✅ | ❌ | ✅ |
| **Cần macOS để lấy key** | ✅ (lần đầu) | ❌ | ✅ (lần đầu) |
| **Dùng trên server sau export** | ✅ | ✅ | ✅ |
| **Plist field** | `secondarySharedSecret` | N/A | `secureLocationsSharedSecret` |

---

### Điểm chung của cả ba loại

- Cùng một endpoint fetch: `POST gateway.icloud.com/findmyservice/v2/fetch`
- Cùng mã hóa AES-128-GCM + P-224 ECDH
- Cùng struct `Location` trả về: `Timestamp`, `Latitude`, `Longitude`, `Accuracy`, `Confidence`, `BatteryLevel`
- Cùng interface `KeySource` → code fetch hoàn toàn giống nhau, chỉ khác nguồn key

```go
// Ba loại đều dùng cùng một cách fetch:
loc, err := reports.NewClient(acc).FetchLocation(ctx, source, 24*time.Hour)
```

---

## What it does

| Capability | Detail |
|---|---|
| **Apple ID login** | GrandSlam SRP-6a + trusted-device or SMS 2FA |
| **Session persistence** | FileStore (disk) or any custom store (Redis, DB, …) |
| **AirTag rolling keys** | Derive primary + secondary P-224 key pairs from Apple pairing secrets |
| **OpenHaystack fixed keys** | Load static P-224 private keys from base64 or JSON |
| **Report fetch** | POST to `gateway.icloud.com/findmyservice/v2/fetch`, batch up to 290 keys/request |
| **Report decrypt** | ECDH (P-224) + X9.63 KDF + AES-128-GCM — returns `Location` with lat/lon/accuracy/confidence/battery/timestamp |
| **iDevice location** | iPhone/iPad/Mac via `secureLocationsSharedSecret` — same endpoint, different plist field |
| **macOS key export** | Read `OwnedBeacons/*.record` + `OwnedDevices/*.record` from searchpartyd, decrypt with Keychain `BeaconStoreKey`, export to portable JSON for use on a server |
| **BLE advertisement** | Encode/decode Apple Find My manufacturer data (20-byte payload) |
| **Key generation** | Generate P-224 key sets for OpenHaystack/Macless firmware |
| **Remote Anisette** | Fetch machine-identity headers from any Anisette-V3 server (required by Apple auth) |

---

## Packages

### `account` — Apple ID authentication

```go
import "github.com/thangvv-tech/find-my-go/account"
```

**Types:**

```go
type LoginState uint8  // LoggedOut | TwoFactorRequired | Authenticated | LoggedIn

type Session struct {
    Email            string
    DSID             string // Apple account numeric ID
    SearchPartyToken string // used to authenticate report fetches
    // ... (internal SRP fields)
}

type Store interface {
    Save(Session) error
    Load(email string) (Session, error)
    Delete(email string) error
}

type FileStore struct{ Dir string } // implements Store; writes JSON, 0600 permissions
```

**Functions:**

```go
// New creates a fresh logged-out account.
func New(email string, provider anisette.Provider, opts ...Option) *Account

// NewFromStore loads existing session from store, or starts fresh.
// Auto-saves after successful login.
func NewFromStore(email string, store Store, provider anisette.Provider, opts ...Option) *Account

// Restore recreates an account from a saved Session (e.g. after server restart).
func Restore(session Session, provider anisette.Provider, opts ...Option) (*Account, error)
```

**Methods on `*Account`:**

```go
// Login performs GrandSlam SRP-6a + optional MobileMe delegate login.
// Returns TwoFactorRequired + ErrTwoFactorRequired when 2FA is needed.
// Anisette headers are fetched once and reused for the entire handshake.
func (a *Account) Login(ctx context.Context, password string) (LoginState, error)

// 2FA — Trusted Device
func (a *Account) RequestTrustedDevice2FA(ctx context.Context) error      // triggers popup (usually not needed; Apple sends code automatically)
func (a *Account) SubmitTrustedDevice2FA(ctx context.Context, code string) (LoginState, error)

// 2FA — SMS
func (a *Account) TrustedPhoneNumbers(ctx context.Context) ([]PhoneNumber, error)
func (a *Account) RequestSMS2FA(ctx context.Context, phoneID int) error
func (a *Account) SubmitSMS2FA(ctx context.Context, phoneID int, code string) (LoginState, error)

// State returns current login state without network.
func (a *Account) State() LoginState

// SearchPartyCredentials returns (DSID, SearchPartyToken, error).
// Used internally by reports.Client; call directly for custom integrations.
func (a *Account) SearchPartyCredentials() (string, string, error)

// AnisetteHeaders returns machine-identity headers for the Search Party fetch request.
func (a *Account) AnisetteHeaders(ctx context.Context) (http.Header, error)

// Session returns a copy of the current session for manual persistence.
func (a *Account) Session() (Session, error)

// HTTPClient returns the underlying *http.Client (always has a cookie jar).
func (a *Account) HTTPClient() *http.Client
```

**Options:**

```go
WithHTTPClient(client *http.Client)      // custom HTTP client (e.g. with proxy)
WithStore(store Store)                   // attach store for auto-save
WithAppleURLs(gsaURL, setupURL string)   // override endpoints (testing)
```

**Usage:**

```go
provider := anisette.NewRemoteProvider("http://127.0.0.1:6969", nil)

// Option A: simple login
acc := account.New("me@apple.id", provider)
state, err := acc.Login(ctx, "password")
if errors.Is(err, account.ErrTwoFactorRequired) {
    // trusted device: Apple already sent popup — just submit the code
    _, err = acc.SubmitTrustedDevice2FA(ctx, "123456")
    // SMS:
    phones, _ := acc.TrustedPhoneNumbers(ctx)
    acc.RequestSMS2FA(ctx, phones[0].ID)
    _, err = acc.SubmitSMS2FA(ctx, phones[0].ID, "123456")
}

// Option B: load from disk, login only if needed
store := account.FileStore{Dir: "./sessions"}
acc = account.NewFromStore("me@apple.id", store, provider)
acc.Login(ctx, "password") // no-op if already logged in; saves session after login

// Option C: restore from saved session bytes (e.g. from Redis)
sess, _ := store.Load("me@apple.id")
acc, err = account.Restore(sess, provider)
```

---

### `accessory` — Keys and accessories

```go
import "github.com/thangvv-tech/find-my-go/accessory"
```

**Key types:**

```go
type KeyPair struct {
    PublicKey              // X, Y *big.Int
    Type      KeyType      // Unknown | Primary | Secondary
    Name      string
}

func (k KeyPair) PrivateKey() []byte                 // 28 bytes
func (k KeyPair) PrivateKeyB64() string
func (k KeyPair) AdvertisementKey() []byte           // P-224 x-coordinate, 28 bytes
func (k KeyPair) HashedAdvertisementKeyB64() string  // SHA-256(adv_key), base64 — used as report ID
func (k KeyPair) SharedSecret(pubkey []byte) ([]byte, error) // P-224 ECDH
func (k KeyPair) MacAddress() string                 // "C4:3A:..." BLE MAC (Random Static)
func (k KeyPair) PublicBytes() []byte                // uncompressed 57-byte P-224 point
```

**Key sources:**

```go
type KeySource interface {
    Keys(from, to time.Time) ([]KeyPair, error)
}

// Fixed: static list of 28-byte P-224 private scalars (OpenHaystack / Macless)
func NewFixed(encoded []string) (FixedKeySource, error)
func FromB64(encoded string) (KeyPair, error)

// Rolling: Apple pairing-secret derivation (AirTag, iDevice)
// Derives primary + 2 secondary candidates per 15-minute interval.
func NewRolling(master, skn, sks []byte, origin time.Time, interval time.Duration) (RollingKeySource, error)
func RollingFromPlist(data []byte) (RollingKeySource, error)   // parse Apple searchpartyd plist
func RollingFromRecord(data, key []byte) (RollingKeySource, error) // decrypt + parse .record
func RollingFromExported(e ExportedKey) (RollingKeySource, error)  // restore from JSON export
```

**Accessory info (macOS):**

```go
type AccessoryType uint8
// AccessoryTypeAirTag, AccessoryTypeIDevice, AccessoryTypeOpenHaystack, AccessoryTypeUnknown

type AccessoryInfo struct {
    Source       RollingKeySource
    Type         AccessoryType
    Model        string   // e.g. "AirTag", "iPhone 15 Pro"
    Identifier   string   // UUID
    SerialNumber string
    PairedAt     time.Time
}

// AirTags from ~/Library/com.apple.icloud.searchpartyd/OwnedBeacons/
func ListAccessories(dir string, key []byte) ([]AccessoryInfo, error)

// iDevices (iPhone/iPad/Mac) from OwnedDevices/
func ListDevices(dir string, key []byte) ([]AccessoryInfo, error)

// Both combined
func ListAll(dir string, key []byte) ([]AccessoryInfo, error)

// macOS Keychain — reads BeaconStoreKey needed to decrypt .record files
func KeychainBeaconStoreKey() ([]byte, error) // darwin only
```

**Export (portable JSON for server use):**

```go
type ExportedKey struct {
    Type         string // "rolling"
    DeviceKind   string // "airtag" | "idevice" | ""
    MasterKey    string // base64, 28 bytes
    SKN          string // base64, 32 bytes — primary shared secret
    SKS          string // base64, 32 bytes — secondary shared secret
    PairedAt     string // RFC3339
    Name         string
    Model        string
    Identifier   string
    SerialNumber string
}

func ExportAccessoryInfo(info AccessoryInfo) (ExportedKey, error)
func ExportedKeysFromJSON(data []byte) ([]ExportedKey, error)
func DecryptRecord(data, key []byte) ([]byte, error) // raw AES-128-GCM decrypt
```

---

### `reports` — Fetch and decrypt location reports

```go
import "github.com/thangvv-tech/find-my-go/reports"
```

**Return type:**

```go
type Location struct {
    Timestamp   time.Time
    Latitude    float64
    Longitude   float64
    Accuracy    float64  // metres
    Confidence  float64  // Apple confidence score
    BatteryLevel uint8   // 0–100 (approximate)
}
```

**Client:**

```go
func NewClient(acc *account.Account) *Client

// Most recent location in a lookback window. Returns nil, nil if no reports.
func (c *Client) FetchLocation(ctx, source, lookback) (*Location, error)

// All locations in [from, to].
func (c *Client) FetchLocationHistory(ctx, source, from, to) ([]Location, error)

// Low-level: all locations for all keys in [from, to], batched 290 keys/request.
func (c *Client) Fetch(ctx, source, from, to) ([]Location, error)

// Low-level: decode a single base64-encoded 88-byte Apple report payload.
func Decode(payload string, key accessory.KeyPair) (Location, error)
```

**Works with any `KeySource`** — fixed, rolling, exported, or custom.

---

### `anisette` — Machine identity headers

```go
import "github.com/thangvv-tech/find-my-go/anisette"
```

Apple's authentication requires device-identity headers (`X-Apple-I-MD`, `X-Mme-Device-Id`, etc.) that can only be generated by an Anisette server.

```go
type Provider interface {
    Headers(ctx context.Context) (http.Header, error)
}

// Connect to any Anisette-V3-compatible server.
func NewRemoteProvider(baseURL string, client *http.Client) *RemoteProvider
```

**Run an Anisette server locally (Docker):**

```bash
docker run -d --restart unless-stopped \
  -p 6969:6969 \
  ghcr.io/fdkevin0/anisette-server-rs:latest
```

Headers returned: `X-Apple-I-MD`, `X-Apple-I-MD-M`, `X-Apple-I-MD-LU`, `X-Apple-I-MD-RINFO`, `X-MMe-Client-Info`, `X-Mme-Device-Id`, `X-Apple-I-SRL-NO`, `X-Apple-I-Client-Time`, `X-Apple-I-TimeZone`, `X-Apple-Locale`.

---

### `ble` — BLE advertisement

```go
import "github.com/thangvv-tech/find-my-go/ble"
```

```go
type Advertisement struct {
    Status  byte
    Key     []byte  // first 6 bytes of advertisement key
    KeyByte byte    // bits 6-7 of advertisement key[0]
}

func NewAdvertisement(key accessory.KeyPair, status byte) Advertisement
func ParseAdvertisement(data []byte) (Advertisement, error) // parses Apple manufacturer data
func (a Advertisement) Bytes() []byte                       // 20-byte payload
```

---

### `keygen` — Key set generation

```go
import "github.com/thangvv-tech/find-my-go/keygen"
```

```go
type Options struct {
    Count     int    // 1–200
    Prefix    string // filename prefix (random UUID if empty)
    OutputDir string // default: "./output"
}

type Result struct {
    Count     int
    Prefix    string
    OutputDir string
}

func GenerateKeys(opts Options) (Result, error)
```

Writes four files per key set:
- `<prefix>_keyfile` — binary private key
- `<prefix>.keys` — base64 key list
- `<prefix>_keys.yaml` — YAML for Macless firmware
- `<prefix>_devices.json` — JSON for OpenHaystack

---

## End-to-end example

```go
package main

import (
    "context"
    "fmt"
    "os"
    "path/filepath"
    "time"

    "github.com/thangvv-tech/find-my-go/accessory"
    "github.com/thangvv-tech/find-my-go/account"
    "github.com/thangvv-tech/find-my-go/anisette"
    "github.com/thangvv-tech/find-my-go/reports"
)

func main() {
    ctx := context.Background()

    // 1. Connect to Anisette server
    provider := anisette.NewRemoteProvider("http://127.0.0.1:6969", nil)

    // 2. Login (loads saved session, or prompts for credentials)
    store := account.FileStore{Dir: "./sessions"}
    acc := account.NewFromStore("me@apple.id", store, provider)
    state, err := acc.Login(ctx, os.Getenv("APPLE_PASSWORD"))
    if err != nil && state == account.TwoFactorRequired {
        // handle 2FA...
    }

    // 3. Load keys (macOS: auto-discover AirTags + iDevices)
    beaconKey, _ := accessory.KeychainBeaconStoreKey()
    dir := filepath.Join(os.Getenv("HOME"), "Library", "com.apple.icloud.searchpartyd")
    infos, _ := accessory.ListAll(dir, beaconKey)

    // 4. Fetch latest location for each device
    client := reports.NewClient(acc)
    for _, info := range infos {
        loc, err := client.FetchLocation(ctx, info.Source, 24*time.Hour)
        if err != nil || loc == nil {
            continue
        }
        fmt.Printf("%s — %.6f, %.6f (±%.0fm) @ %s\n",
            info.Model, loc.Latitude, loc.Longitude, loc.Accuracy,
            loc.Timestamp.Format(time.RFC3339))
    }
}
```

**Server-side (no Mac required):**

```bash
# 1. On your Mac — export key material
findmy-cli export --output accessories.json

# 2. Copy to server
scp accessories.json user@server:~/

# 3. On server — login once, then fetch anytime
findmy-cli login me@apple.id
findmy-cli fetch --keys accessories.json --format json
```

---

## CLI — findmy-cli

```bash
go install github.com/thangvv-tech/find-my-go/cmd/findmy-cli@latest
# or: make build
```

| Command | Description |
|---|---|
| `findmy-cli login <email>` | Authenticate and save session |
| `findmy-cli logout <email>` | Remove saved session |
| `findmy-cli status <email>` | Show login state |
| `findmy-cli fetch` | Fetch and decrypt location reports |
| `findmy-cli export` | Export key material from macOS to portable JSON |
| `findmy-cli keygen` | Generate P-224 keys for OpenHaystack/Macless firmware |

Global flags: `--anisette-url` (default `http://127.0.0.1:6969`), `--session-dir`.

### fetch flags

| Flag | Default | Description |
|---|---|---|
| `--auto` | false | Auto-discover AirTags + iDevices from macOS Keychain |
| `--plist` | — | Apple `.plist` or `.record` file |
| `--key` | — | Base64 private key (repeatable) |
| `--keys` | — | JSON key file (OpenHaystack or exported) |
| `--from` | `24h` | Lookback duration (e.g. `48h`, `6h`) |
| `--to` | now | RFC3339 end time |
| `--format` | `text` | `text` or `json` |
| `--no-save-session` | false | Do not persist session |

### Shell completion

```bash
findmy-cli completion bash > /etc/bash_completion.d/findmy-cli
findmy-cli completion zsh  > "${fpath[1]}/_findmy-cli"
findmy-cli completion fish > ~/.config/fish/completions/findmy-cli.fish
```

---

## Apple TLS on Linux

`gsa.apple.com` uses Apple's own root CA which some Linux bundles omit:

```bash
cd /tmp
curl -fLO https://www.apple.com/appleca/AppleIncRootCertificate.cer
openssl x509 -inform DER -in AppleIncRootCertificate.cer -out apple-root.crt
sudo install -m 0644 apple-root.crt /usr/local/share/ca-certificates/
sudo update-ca-certificates
```

Do **not** use `InsecureSkipVerify`. Do **not** install a certificate whose issuer is not Apple — that is TLS interception.

---

## Custom session store

```go
// Implement three methods to integrate with any backend.
type Store interface {
    Save(account.Session) error
    Load(email string) (account.Session, error)
    Delete(email string) error
}

// Example: in-memory (testing)
type MemStore struct{ m map[string]account.Session }
func (s *MemStore) Save(sess account.Session) error { s.m[sess.Email] = sess; return nil }
func (s *MemStore) Load(email string) (account.Session, error) {
    sess, ok := s.m[email]
    if !ok { return account.Session{}, account.ErrInvalidSession }
    return sess, nil
}
func (s *MemStore) Delete(email string) error { delete(s.m, email); return nil }
```

A Redis or database store follows the same pattern. The `Session` struct is JSON-serializable.

---

## Development

```bash
make test      # go test -race ./...
make fmt       # gofmt -w
make vet       # go vet ./...
make lint      # golangci-lint run
make coverage  # HTML coverage report
make build     # outputs ./findmy-cli
```

---

## License

MIT — Thắng Vũ
