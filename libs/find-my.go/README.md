# find-my-go

Go library for Apple's Find My Search Party protocol — SRP authentication, ECDH, AES-128-GCM, rolling P-224 keys, BLE advertisement encoding.

## Features

- **Apple account auth** — GrandSlam SRP-6a login, trusted-device & SMS 2FA
- **Rolling keys** — Apple pairing-secret derivation (FindMyAccessory) and fixed key cycling
- **Report fetching** — Fetch and decrypt encrypted Search Party location reports
- **BLE advertisement** — Encode/decode Apple Find My manufacturer data payloads
- **Key generation** — Generate P-224 key sets compatible with OpenHaystack/macless-haystack firmware
- **Session persistence** — Secure JSON session files (FileStore)
- **Remote Anisette** — Fetch machine-identity headers from any Anisette-V3 server

## Install

```bash
go get github.com/thangvv-tech/find-my-go
```

## Quick start

```go
import (
    "context"
    "time"

    "github.com/thangvv-tech/find-my-go/accessory"
    "github.com/thangvv-tech/find-my-go/account"
    "github.com/thangvv-tech/find-my-go/anisette"
    "github.com/thangvv-tech/find-my-go/reports"
)

ctx := context.Background()

// 1. Anisette provider
provider := anisette.NewRemoteProvider("http://127.0.0.1:6969", nil)

// 2. Login
acc := account.New("your@apple.id", provider)
state, err := acc.Login(ctx, "password")

// 3. Load keys
source, err := accessory.NewFixed([]string{"base64PrivateKey..."})

// 4. Fetch reports
locations, err := reports.NewClient(acc).Fetch(ctx, source, time.Now().Add(-24*time.Hour), time.Now())
```

## Packages

| Package | Description |
|---|---|
| `accessory` | P-224 KeyPair, fixed/rolling KeySource, plist loader (`RollingFromPlist`), MAC address |
| `account` | Apple ID auth, 2FA, pluggable session store (`Store` interface), `FileStore` |
| `anisette` | Remote Anisette-V3 header provider |
| `reports` | Search Party report fetch/decrypt; `FetchLocation`, `FetchLocationHistory` helpers |
| `ble` | BLE advertisement encode/decode (`ParseAdvertisement`, `NewAdvertisement`) |
| `keygen` | P-224 key set generation for OpenHaystack/Macless firmware |

## Key generation

```go
result, err := keygen.GenerateKeys(keygen.Options{
    Count:     12,
    Prefix:    "MYTAG",
    OutputDir: "./output",
})
// Writes: MYTAG_keyfile, MYTAG.keys, MYTAG_keys.yaml, MYTAG_devices.json
```

## Loading AirTag keys from Apple plist

```go
// plist from ~/Library/com.apple.icloud.searchpartyd/
data, _ := os.ReadFile("AirTag.plist")
source, err := accessory.RollingFromPlist(data)

loc, err := reports.NewClient(acc).FetchLocation(ctx, source, 24*time.Hour)
```

## Session persistence

```go
// FileStore (default) — saves per email under dir
store := account.FileStore{Dir: "./sessions"}

// NewFromStore: loads existing session or starts fresh; auto-saves after login
acc := account.NewFromStore("me@apple.id", store, provider)
state, err := acc.Login(ctx, password)

// Custom store (Redis, DB, memory, …) — implement two methods:
type Store interface {
    Save(Session) error
    Load(email string) (Session, error)
}
```

## CLI — findmy-cli

### Install

```bash
go install github.com/thangvv-tech/find-my-go/cmd/findmy-cli@latest
```

Or build locally:

```bash
make build   # outputs ./findmy-cli
```

### Global flags

Available on every subcommand:

| Flag | Default | Description |
|---|---|---|
| `--anisette-url` | `http://127.0.0.1:6969` | Anisette server URL |
| `--session-dir` | `$CONFIG/find-my-go/sessions` | Session storage directory |

### login

Authenticate with Apple ID and save session for future use.

```bash
findmy-cli login me@apple.id
# Apple ID password: ••••••••
# Logged in as me@apple.id
```

#### Apple TLS certificate on Linux

`findmy-cli login` connects directly to `https://gsa.apple.com`. If login fails with `x509: certificate signed by unknown authority` or `self-signed certificate in certificate chain`, verify the system certificate store first:

```bash
curl -I https://gsa.apple.com
```

Apple sends an `Apple Root CA` chain. Some Linux CA bundles do not include this root. Download it only from Apple's Certificate Authority site, convert it to PEM, then add it to Ubuntu's system trust store:

```bash
cd /tmp
curl -fLO https://www.apple.com/appleca/AppleIncRootCertificate.cer
openssl x509 -inform DER -in AppleIncRootCertificate.cer -out AppleIncRootCertificate.crt
sudo install -m 0644 AppleIncRootCertificate.crt \
  /usr/local/share/ca-certificates/apple-inc-root-ca.crt
sudo update-ca-certificates
curl -I https://gsa.apple.com
```

Retry login only after `curl` completes without an SSL certificate error. Do not disable TLS verification with `NODE_TLS_REJECT_UNAUTHORIZED=0`, `curl -k`, or Go `InsecureSkipVerify`.

If the certificate issuer is not Apple, do not install it. Disable the VPN, proxy, antivirus HTTPS scanning, or network TLS inspection that injected it instead.

If two-factor authentication is required:

```
2FA method [trusted/sms] (trusted): sms
1: +84 *** *** 123
SMS phone number [1]: 1
SMS verification code: 123456
```

### logout

Remove saved session.

```bash
findmy-cli logout me@apple.id
# Logged out me@apple.id
```

### status

Check whether a saved session exists.

```bash
findmy-cli status me@apple.id
# Logged in as me@apple.id
```

### fetch

Fetch and decrypt location reports. Uses saved session if available; otherwise prompts for password.

```bash
# Auto-discover all AirTags from macOS (reads BeaconStoreKey from Keychain)
findmy-cli fetch --auto

# Single Apple .plist or encrypted .record file
findmy-cli fetch --plist ~/Library/com.apple.icloud.searchpartyd/OwnedBeacons/<uuid>.record

# From a JSON key file (OpenHaystack / Macless)
findmy-cli fetch --keys ./my_keys.json

# Single Base64 key
findmy-cli fetch --key <base64PrivateKey>

# Multiple sources at once
findmy-cli fetch --auto --keys ./extra_keys.json

# Custom time window (default: last 24h)
findmy-cli fetch --auto --from 48h
findmy-cli fetch --auto --from 6h --to 2024-01-01T00:00:00Z

# JSON output
findmy-cli fetch --auto --format json
```

| Flag | Default | Description |
|---|---|---|
| `--auto` | false | Auto-discover AirTags from macOS Keychain + searchpartyd (macOS only) |
| `--plist` | — | Path to Apple `.plist` or encrypted `.record` file |
| `--key` | — | Base64 private key (repeatable) |
| `--keys` | — | Path to OpenHaystack/Macless JSON key file |
| `--from` | `24h` | Lookback duration |
| `--to` | now | RFC3339 end time |
| `--format` | `text` | Output format: `text` or `json` |
| `--no-save-session` | false | Do not persist session after login |

### export (macOS only)

Export AirTag key material from your Mac to a portable JSON file. Run once on Mac, use anywhere.

```bash
# On your Mac — exports all paired AirTags
findmy-cli export --output accessories.json

# Copy to server
scp accessories.json user@server:~/

# On the server — no Mac, no Keychain, no searchpartyd needed
findmy-cli login me@apple.id
findmy-cli fetch --keys accessories.json --format json
```

The exported file contains only the cryptographic key material (`masterKey`, `skn`, `sks`, `pairedAt`) — enough to derive rolling advertisement keys indefinitely. It does **not** contain location data.

### keygen

Generate P-224 key sets for OpenHaystack / Macless firmware.

```bash
findmy-cli keygen --count 12 --prefix MYTAG --output ./output
# Generated 12 keys with prefix "MYTAG" in ./output
# Writes: MYTAG_keyfile, MYTAG.keys, MYTAG_keys.yaml, MYTAG_devices.json
```

| Flag | Default | Description |
|---|---|---|
| `--count` | `1` | Number of keys to generate (1–200) |
| `--prefix` | — | Key set name prefix (random if empty) |
| `--output` | `./output` | Output directory |

### Shell completion

```bash
findmy-cli completion bash > /etc/bash_completion.d/findmy-cli
findmy-cli completion zsh > "${fpath[1]}/_findmy-cli"
findmy-cli completion fish > ~/.config/fish/completions/findmy-cli.fish
```

## Development

```bash
make test      # run tests with race detector
make fmt       # gofmt
make vet       # go vet
make lint      # golangci-lint (requires golangci-lint installed)
make coverage  # HTML coverage report
```

## License

MIT — Thắng Vũ
