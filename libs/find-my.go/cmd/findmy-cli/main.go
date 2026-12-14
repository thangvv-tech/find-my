// Command findmy-cli authenticates with Apple and fetches Find My reports.
package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/manifoldco/promptui"
	"github.com/spf13/cobra"
	"golang.org/x/term"

	"github.com/thangvv-tech/find-my-go/accessory"
	"github.com/thangvv-tech/find-my-go/account"
	"github.com/thangvv-tech/find-my-go/anisette"
	"github.com/thangvv-tech/find-my-go/keygen"
	"github.com/thangvv-tech/find-my-go/reports"
)

func main() {
	if err := rootCmd().ExecuteContext(context.Background()); err != nil {
		os.Exit(1)
	}
}

// sharedFlags are global flags available to all subcommands.
type sharedFlags struct {
	anisetteURL string
	sessionDir  string
}

func rootCmd() *cobra.Command {
	sf := &sharedFlags{}
	root := &cobra.Command{
		Use:   "findmy-cli",
		Short: "Apple Find My Search Party CLI",
		Long:  "Authenticate with Apple ID and fetch encrypted Find My location reports.",
	}
	dir, _ := defaultSessionDir()
	root.PersistentFlags().StringVar(&sf.anisetteURL, "anisette-url", "http://127.0.0.1:6969", "Anisette server URL")
	root.PersistentFlags().StringVar(&sf.sessionDir, "session-dir", dir, "Session directory")
	root.AddCommand(
		loginCmd(sf),
		logoutCmd(sf),
		statusCmd(sf),
		fetchCmd(sf),
		exportCmd(),
		keygenCmd(),
	)
	return root
}

// --- login ---

func loginCmd(sf *sharedFlags) *cobra.Command {
	return &cobra.Command{
		Use:   "login <email>",
		Short: "Authenticate with Apple ID and save session",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			return runLogin(cmd.Context(), sf, args[0])
		},
	}
}

func runLogin(ctx context.Context, sf *sharedFlags, email string) error {
	store := account.FileStore{Dir: sf.sessionDir}
	provider := anisette.NewRemoteProvider(sf.anisetteURL, nil)

	// Already logged in?
	if sess, err := store.Load(email); err == nil {
		acc, _ := account.Restore(sess, provider)
		if acc != nil && acc.State() == account.LoggedIn {
			fmt.Println("Already logged in as", email)
			return nil
		}
	}

	password, err := promptPassword()
	if err != nil {
		return err
	}
	acc := account.NewFromStore(email, store, provider)
	state, err := acc.Login(ctx, password)
	if errors.Is(err, account.ErrDeviceApprovalRequired) {
		if strings.Contains(err.Error(), "try again later") {
			return fmt.Errorf("Apple is rate-limiting this account. Wait 15–30 minutes then retry: %w", err)
		}
		fmt.Println("Apple sent a verification code to your trusted device.")
		fmt.Println("If no code appeared, press Enter to retry without a code.")
		p := &promptui.Prompt{Label: "6-digit code (or Enter to skip)"}
		code, pErr := p.Run()
		if pErr != nil && pErr.Error() != "^C" {
			return pErr
		}
		code = strings.TrimSpace(code)
		if code != "" {
			state, err = acc.SubmitDeviceApprovalCode(ctx, code)
		} else {
			state, err = acc.RetryMobileMe(ctx)
		}
	}
	if errors.Is(err, account.ErrTwoFactorRequired) || state == account.TwoFactorRequired {
		if err := completeTwoFactor(ctx, acc); err != nil {
			return err
		}
	} else if err != nil {
		return err
	}
	fmt.Println("Logged in as", email)
	return nil
}

// --- logout ---

func logoutCmd(sf *sharedFlags) *cobra.Command {
	return &cobra.Command{
		Use:   "logout <email>",
		Short: "Remove saved Apple ID session",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			store := account.FileStore{Dir: sf.sessionDir}
			if err := store.Delete(args[0]); err != nil {
				return err
			}
			fmt.Println("Logged out", args[0])
			return nil
		},
	}
}

// --- status ---

func statusCmd(sf *sharedFlags) *cobra.Command {
	return &cobra.Command{
		Use:   "status <email>",
		Short: "Show saved session status for an Apple ID",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			store := account.FileStore{Dir: sf.sessionDir}
			provider := anisette.NewRemoteProvider(sf.anisetteURL, nil)
			sess, err := store.Load(args[0])
			if errors.Is(err, os.ErrNotExist) || errors.Is(err, account.ErrInvalidSession) {
				fmt.Println("Not logged in")
				return nil
			}
			if err != nil {
				return err
			}
			acc, err := account.Restore(sess, provider)
			if err != nil {
				fmt.Println("Not logged in")
				return nil
			}
			switch acc.State() {
			case account.LoggedIn:
				fmt.Printf("Logged in as %s\n", args[0])
			case account.TwoFactorRequired:
				fmt.Printf("Session for %s requires 2FA\n", args[0])
			default:
				fmt.Println("Not logged in")
			}
			return nil
		},
	}
}

// --- fetch ---

type fetchFlags struct {
	keys         []string
	keysFile     string
	plistFile    string
	autoDiscover bool
	from         string
	to           string
	format       string
	noSave       bool
}

func fetchCmd(sf *sharedFlags) *cobra.Command {
	f := &fetchFlags{}
	cmd := &cobra.Command{
		Use:   "fetch",
		Short: "Fetch and decrypt Find My location reports",
		RunE: func(cmd *cobra.Command, _ []string) error {
			return runFetch(cmd.Context(), sf, f)
		},
	}
	cmd.Flags().StringArrayVar(&f.keys, "key", nil, "Base64 private key (repeatable)")
	cmd.Flags().StringVar(&f.keysFile, "keys", "", "OpenHaystack/Macless JSON key file")
	cmd.Flags().StringVar(&f.plistFile, "plist", "", "Apple searchpartyd .plist or .record file")
	cmd.Flags().BoolVar(&f.autoDiscover, "auto", false, "Auto-discover AirTags from ~/Library/com.apple.icloud.searchpartyd (macOS only)")
	cmd.Flags().StringVar(&f.from, "from", "24h", "Lookback duration (e.g. 24h, 48h)")
	cmd.Flags().StringVar(&f.to, "to", "", "RFC3339 end time (default: now)")
	cmd.Flags().StringVar(&f.format, "format", "text", "Output format: text or json")
	cmd.Flags().BoolVar(&f.noSave, "no-save-session", false, "Do not persist session after login")
	return cmd
}

func runFetch(ctx context.Context, sf *sharedFlags, f *fetchFlags) error {
	// Build key sources
	var sources []accessory.KeySource

	// --auto: discover AirTags + iDevices from macOS searchpartyd
	if f.autoDiscover {
		key, err := accessory.KeychainBeaconStoreKey()
		if err != nil {
			return fmt.Errorf("auto-discover: %w", err)
		}
		dir := filepath.Join(os.Getenv("HOME"), "Library", "com.apple.icloud.searchpartyd")
		infos, err := accessory.ListAll(dir, key)
		if err != nil {
			return fmt.Errorf("list accessories: %w", err)
		}
		if len(infos) == 0 {
			return fmt.Errorf("no accessories or devices found in %s", dir)
		}
		for _, info := range infos {
			label := info.Model
			if label == "" {
				label = info.Identifier
			}
			kind := "accessory"
			if info.Type == accessory.AccessoryTypeIDevice {
				kind = "iDevice"
			}
			fmt.Fprintf(os.Stderr, "Found %s: %s\n", kind, label)
			sources = append(sources, info.Source)
		}
	}

	// --plist: single .plist or .record file
	if f.plistFile != "" {
		data, err := os.ReadFile(f.plistFile)
		if err != nil {
			return err
		}
		var src accessory.RollingKeySource
		// Try plain plist first, then encrypted record
		src, err = accessory.RollingFromPlist(data)
		if err != nil {
			key, kErr := accessory.KeychainBeaconStoreKey()
			if kErr != nil {
				return fmt.Errorf("parse plist: %w (also tried encrypted: keychain unavailable: %v)", err, kErr)
			}
			src, err = accessory.RollingFromRecord(data, key)
			if err != nil {
				return fmt.Errorf("parse plist/record: %w", err)
			}
		}
		sources = append(sources, src)
	}

	// --keys / --key: OpenHaystack fixed keys or exported rolling keys
	if f.keysFile != "" || len(f.keys) > 0 {
		srcs, err := loadSources(f.keys, f.keysFile)
		if err != nil {
			return err
		}
		sources = append(sources, srcs...)
	}

	// Nothing specified: prompt for a single key
	if len(sources) == 0 {
		fmt.Print("Private key (Base64): ")
		value, err := readLine()
		if err != nil {
			return err
		}
		src, err := accessory.NewFixed([]string{strings.TrimSpace(value)})
		if err != nil {
			return fmt.Errorf("load key: %w", err)
		}
		sources = append(sources, src)
	}

	// Merge sources into a multi-source wrapper
	source := multiSource(sources)

	store := account.FileStore{Dir: sf.sessionDir}
	provider := anisette.NewRemoteProvider(sf.anisetteURL, nil)

	email, err := promptEmail()
	if err != nil {
		return err
	}

	var acc *account.Account
	if sess, loadErr := store.Load(email); loadErr == nil {
		acc, err = account.Restore(sess, provider)
		if err == nil {
			fmt.Fprintln(os.Stderr, "Using saved Apple session.")
		} else {
			acc = nil
		}
	}
	if acc == nil {
		password, err := promptPassword()
		if err != nil {
			return err
		}
		opts := []account.Option{}
		if !f.noSave {
			opts = append(opts, account.WithStore(store))
		}
		acc = account.New(email, provider, opts...)
		state, err := acc.Login(ctx, password)
		if errors.Is(err, account.ErrTwoFactorRequired) || state == account.TwoFactorRequired {
			if err := completeTwoFactor(ctx, acc); err != nil {
				return err
			}
			state, err = acc.Login(ctx, password)
			if errors.Is(err, account.ErrTwoFactorRequired) || state == account.TwoFactorRequired {
				return fmt.Errorf("Apple account still requires 2FA")
			}
			if err != nil {
				return err
			}
		} else if err != nil {
			return err
		}
	}

	lookback, err := time.ParseDuration(f.from)
	if err != nil {
		return fmt.Errorf("parse --from: %w", err)
	}
	end := time.Now()
	if f.to != "" {
		end, err = time.Parse(time.RFC3339, f.to)
		if err != nil {
			return fmt.Errorf("parse --to: %w", err)
		}
	}
	locations, err := reports.NewClient(acc).Fetch(ctx, source, end.Add(-lookback), end)
	if err != nil {
		return err
	}
	return renderLocations(f.format, locations)
}

// --- export ---

func exportCmd() *cobra.Command {
	var output string
	cmd := &cobra.Command{
		Use:   "export",
		Short: "Export AirTag key material from macOS to a portable JSON file for use on a server",
		Long: `Reads AirTag keys from ~/Library/com.apple.icloud.searchpartyd using the
BeaconStoreKey from macOS Keychain, then writes a JSON file containing the
key material needed to fetch locations on any machine (no Mac required after export).`,
		RunE: func(cmd *cobra.Command, _ []string) error {
			return runExport(output)
		},
	}
	cmd.Flags().StringVar(&output, "output", "accessories.json", "Output JSON file path")
	return cmd
}

func runExport(output string) error {
	key, err := accessory.KeychainBeaconStoreKey()
	if err != nil {
		return fmt.Errorf("read BeaconStoreKey: %w", err)
	}
	dir := filepath.Join(os.Getenv("HOME"), "Library", "com.apple.icloud.searchpartyd")
	infos, err := accessory.ListAll(dir, key)
	if err != nil {
		return fmt.Errorf("list accessories: %w", err)
	}
	if len(infos) == 0 {
		return fmt.Errorf("no accessories or devices found in %s", dir)
	}
	exported := make([]accessory.ExportedKey, 0, len(infos))
	for _, info := range infos {
		label := info.Name
		if label == "" {
			label = info.Model
		}
		if label == "" {
			label = info.Identifier
		}
		kind := "accessory"
		if info.Type == accessory.AccessoryTypeIDevice {
			kind = "iDevice"
		}
		fmt.Fprintf(os.Stderr, "Exporting %s: %s\n", kind, label)
		ek, err := accessory.ExportAccessoryInfo(info)
		if err != nil {
			return err
		}
		exported = append(exported, ek)
	}
	data, err := json.MarshalIndent(exported, "", "  ")
	if err != nil {
		return err
	}
	if err := writePrivateFile(output, data); err != nil {
		return err
	}
	fmt.Printf("Exported %d accessories to %s\n", len(exported), output)
	fmt.Println("Copy this file to your server and use: findmy-cli fetch --keys accessories.json")
	return nil
}

// --- keygen ---

func keygenCmd() *cobra.Command {
	var count int
	var prefix, outputDir string
	cmd := &cobra.Command{
		Use:   "keygen",
		Short: "Generate P-224 key sets for OpenHaystack/Macless firmware",
		RunE: func(cmd *cobra.Command, _ []string) error {
			result, err := keygen.GenerateKeys(keygen.Options{Count: count, Prefix: prefix, OutputDir: outputDir})
			if err != nil {
				return err
			}
			fmt.Fprintf(cmd.OutOrStdout(), "Generated %d keys with prefix %q in %s\n", result.Count, result.Prefix, result.OutputDir)
			return nil
		},
	}
	cmd.Flags().IntVar(&count, "count", 1, "Number of keys to generate (1–200)")
	cmd.Flags().StringVar(&prefix, "prefix", "", "Key set name prefix (random if empty)")
	cmd.Flags().StringVar(&outputDir, "output", "./output", "Output directory")
	return cmd
}

// --- helpers ---

func writePrivateFile(path string, data []byte) error {
	dir := filepath.Dir(path)
	tmp, err := os.CreateTemp(dir, ".findmy-export-*")
	if err != nil {
		return err
	}
	tmpPath := tmp.Name()
	defer os.Remove(tmpPath)
	if err := tmp.Chmod(0o600); err != nil {
		tmp.Close()
		return err
	}
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmpPath, path)
}

func defaultSessionDir() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "find-my-go", "sessions"), nil
}

func readLine() (string, error) {
	var line string
	_, err := fmt.Scanln(&line)
	if err != nil && err.Error() == "unexpected newline" {
		return "", nil
	}
	return line, err
}

func promptEmail() (string, error) {
	p := &promptui.Prompt{Label: "Apple ID email"}
	return p.Run()
}

func promptPassword() (string, error) {
	if term.IsTerminal(int(os.Stdin.Fd())) {
		p := &promptui.Prompt{Label: "Apple ID password", Mask: '•'}
		return p.Run()
	}
	fmt.Print("Apple ID password: ")
	return readLine()
}

func completeTwoFactor(ctx context.Context, acc *account.Account) error {
	sel := &promptui.Select{
		Label: "2FA method",
		Items: []string{"Trusted Device", "SMS"},
	}
	methodIdx, _, err := sel.Run()
	if err != nil {
		return err
	}

	if methodIdx == 0 { // Trusted Device
		if err := acc.RequestTrustedDevice2FA(ctx); err != nil {
			return fmt.Errorf("Apple refused to send a trusted-device prompt, so no code will arrive: %w", err)
		}
		fmt.Println("Tap Allow on your trusted device, then enter the code it shows.")
		p := &promptui.Prompt{Label: "Verification code"}
		code, err := p.Run()
		if err != nil {
			return err
		}
		_, err = acc.SubmitTrustedDevice2FA(ctx, strings.TrimSpace(code))
		return err
	}

	// SMS
	phones, err := acc.TrustedPhoneNumbers(ctx)
	if err != nil {
		return err
	}
	if len(phones) == 0 {
		return fmt.Errorf("no trusted phone numbers")
	}
	items := make([]string, len(phones))
	for i, ph := range phones {
		items[i] = ph.NumberWithDialCode
	}
	phoneSel := &promptui.Select{Label: "Phone number", Items: items}
	phoneIdx, _, err := phoneSel.Run()
	if err != nil {
		return err
	}
	if err := acc.RequestSMS2FA(ctx, phones[phoneIdx].ID); err != nil {
		return err
	}
	cp := &promptui.Prompt{Label: "SMS verification code"}
	code, err := cp.Run()
	if err != nil {
		return err
	}
	_, err = acc.SubmitSMS2FA(ctx, phones[phoneIdx].ID, strings.TrimSpace(code))
	return err
}

// multiSource merges multiple KeySource into one.
type multiSource []accessory.KeySource

func (m multiSource) Keys(from, to time.Time) ([]accessory.KeyPair, error) {
	var all []accessory.KeyPair
	for _, src := range m {
		keys, err := src.Keys(from, to)
		if err != nil {
			return nil, err
		}
		all = append(all, keys...)
	}
	return all, nil
}

// loadSources returns KeySource list from --key flags and/or a key file.
// Key file can be: exported rolling keys JSON (from `export` command) or OpenHaystack fixed keys JSON.
func loadSources(flags []string, path string) ([]accessory.KeySource, error) {
	var sources []accessory.KeySource

	// --key flags: always fixed keys
	if len(flags) > 0 {
		src, err := accessory.NewFixed(flags)
		if err != nil {
			return nil, fmt.Errorf("load --key: %w", err)
		}
		sources = append(sources, src)
	}

	if path == "" {
		return sources, nil
	}

	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}

	// Try exported rolling keys format first
	if exported, err := accessory.ExportedKeysFromJSON(data); err == nil && len(exported) > 0 && exported[0].Type == "rolling" {
		for _, e := range exported {
			src, err := accessory.RollingFromExported(e)
			if err != nil {
				return nil, fmt.Errorf("restore exported key %q: %w", e.Identifier, err)
			}
			sources = append(sources, src)
		}
		return sources, nil
	}

	// Fallback: OpenHaystack/Macless fixed keys JSON
	var raw any
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, fmt.Errorf("decode key file: %w", err)
	}
	keyStrings := findBase64Keys(raw)
	if len(keyStrings) > 0 {
		src, err := accessory.NewFixed(keyStrings)
		if err != nil {
			return nil, fmt.Errorf("load keys file: %w", err)
		}
		sources = append(sources, src)
	}
	return sources, nil
}

func findBase64Keys(value any) []string {
	switch v := value.(type) {
	case string:
		if decoded, err := base64.StdEncoding.DecodeString(v); err == nil && len(decoded) == 28 {
			return []string{v}
		}
	case []any:
		var result []string
		for _, item := range v {
			result = append(result, findBase64Keys(item)...)
		}
		return result
	case map[string]any:
		var result []string
		for _, item := range v {
			result = append(result, findBase64Keys(item)...)
		}
		return result
	}
	return nil
}

func renderLocations(format string, locations []reports.Location) error {
	if format == "json" {
		if locations == nil {
			locations = []reports.Location{}
		}
		data, err := json.MarshalIndent(locations, "", "  ")
		if err != nil {
			return err
		}
		fmt.Println(string(data))
		return nil
	}
	if len(locations) == 0 {
		fmt.Println("No reports found.")
		return nil
	}
	fmt.Println("TIME\tLATITUDE\tLONGITUDE\tACCURACY\tCONFIDENCE\tBATTERY")
	for _, l := range locations {
		fmt.Printf("%s\t%.7f\t%.7f\t%.0f\t%.0f\t%d\n",
			l.Timestamp.Format(time.RFC3339), l.Latitude, l.Longitude, l.Accuracy, l.Confidence, l.BatteryLevel)
	}
	return nil
}
