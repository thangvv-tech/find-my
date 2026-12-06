// Package keygen generates P-224 key sets for Find My accessories.
package keygen

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/thangvv-tech/find-my-go/accessory"
)

// Options configures key generation.
type Options struct {
	Count     int
	Prefix    string // random hex if empty
	OutputDir string // "./output" if empty
}

// Result reports the outcome of GenerateKeys.
type Result struct {
	OutputDir string
	Prefix    string
	Count     int
}

// GenerateKeys generates Count P-224 keys and writes four output files:
// {prefix}_keyfile (binary), {prefix}.keys (text), {prefix}_keys.yaml, {prefix}_devices.json.
func GenerateKeys(opts Options) (Result, error) {
	if opts.Count < 1 || opts.Count > 200 {
		return Result{}, fmt.Errorf("count must be 1–200")
	}
	if opts.Prefix == "" {
		b := make([]byte, 3)
		if _, err := rand.Read(b); err != nil {
			return Result{}, err
		}
		opts.Prefix = strings.ToUpper(fmt.Sprintf("%x", b))
	}
	if opts.Prefix == "." || opts.Prefix == ".." || strings.ContainsAny(opts.Prefix, `/\\`) {
		return Result{}, fmt.Errorf("prefix must be a single filename component")
	}
	if opts.OutputDir == "" {
		opts.OutputDir = filepath.Join(".", "output")
	}
	if err := os.MkdirAll(opts.OutputDir, 0o755); err != nil {
		return Result{}, err
	}

	keys, err := generateKeys(opts.Count)
	if err != nil {
		return Result{}, err
	}

	keyfile := make([]byte, 1+28*len(keys))
	keyfile[0] = byte(len(keys))
	keysLines := make([]string, 0, len(keys)*3)
	yamlLines := make([]string, 0, len(keys)+1)
	yamlLines = append(yamlLines, "  keys:")
	privateKeys := make([]string, len(keys))

	for i, kp := range keys {
		adv := kp.AdvertisementKey()
		copy(keyfile[1+i*28:], adv)
		h := sha256.Sum256(adv)
		privateKeys[i] = kp.PrivateKeyB64()
		keysLines = append(keysLines,
			"Private key: "+kp.PrivateKeyB64(),
			"Advertisement key: "+kp.AdvertisementKeyB64(),
			"Hashed adv key: "+base64.StdEncoding.EncodeToString(h[:]),
		)
		yamlLines = append(yamlLines, `    - "`+kp.AdvertisementKeyB64()+`"`)
	}

	// JS convention: last key is main, rest are additional
	main := privateKeys[len(privateKeys)-1]
	additional := privateKeys[:len(privateKeys)-1]
	device := map[string]any{
		"name":        opts.Prefix,
		"color":       "#3b82f6",
		"icon":        "tag",
		"privateKeys": append([]string{main}, additional...),
	}
	deviceJSON, err := json.MarshalIndent(device, "", "    ")
	if err != nil {
		return Result{}, err
	}

	p := opts.Prefix
	files := map[string][]byte{
		p + "_keyfile":      keyfile,
		p + ".keys":         []byte(strings.Join(keysLines, "\n")),
		p + "_keys.yaml":    []byte(strings.Join(yamlLines, "\n")),
		p + "_devices.json": deviceJSON,
	}
	for name, data := range files {
		path := filepath.Join(opts.OutputDir, name)
		file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
		if err != nil {
			return Result{}, err
		}
		_, writeErr := file.Write(data)
		closeErr := file.Close()
		if writeErr != nil {
			return Result{}, writeErr
		}
		if closeErr != nil {
			return Result{}, closeErr
		}
	}
	return Result{OutputDir: opts.OutputDir, Prefix: opts.Prefix, Count: opts.Count}, nil
}

// GeneratePrivateKeys returns count base64-encoded P-224 private keys.
func GeneratePrivateKeys(count int) ([]string, error) {
	if count < 1 || count > 200 {
		return nil, fmt.Errorf("count must be 1–200")
	}
	keys, err := generateKeys(count)
	if err != nil {
		return nil, err
	}
	out := make([]string, len(keys))
	for i, kp := range keys {
		out[i] = kp.PrivateKeyB64()
	}
	return out, nil
}

// BuildKeyfileBuffer reconstructs the binary .keyfile from base64-encoded private keys.
func BuildKeyfileBuffer(privateKeysB64 []string) ([]byte, error) {
	if len(privateKeysB64) > 255 {
		return nil, fmt.Errorf("keyfile supports at most 255 keys")
	}
	buf := make([]byte, 1+28*len(privateKeysB64))
	buf[0] = byte(len(privateKeysB64))
	for i, privB64 := range privateKeysB64 {
		kp, err := accessory.FromB64(privB64)
		if err != nil {
			return nil, fmt.Errorf("key %d: %w", i, err)
		}
		copy(buf[1+i*28:], kp.AdvertisementKey())
	}
	return buf, nil
}

// generateKeys returns count valid KeyPairs, rejecting any whose hashed adv key
// has "/" in the first 7 chars of its base64 encoding (Apple hash compatibility).
func generateKeys(count int) ([]accessory.KeyPair, error) {
	keys := make([]accessory.KeyPair, 0, count)
	for len(keys) < count {
		kp, err := accessory.RandomKeyPair()
		if err != nil {
			return nil, err
		}
		if strings.Contains(kp.HashedAdvertisementKeyB64()[:7], "/") {
			continue
		}
		keys = append(keys, kp)
	}
	return keys, nil
}
