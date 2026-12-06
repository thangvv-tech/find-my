//go:build ignore

package main

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"time"

	"golang.org/x/term"

	"github.com/thangvv-tech/find-my-go/accessory"
	"github.com/thangvv-tech/find-my-go/account"
	"github.com/thangvv-tech/find-my-go/anisette"
	"github.com/thangvv-tech/find-my-go/reports"
)

func main() {
	if err := run(context.Background()); err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func run(ctx context.Context) error {
	fmt.Println("=== find-my-go E2E Example ===")

	provider := anisette.NewRemoteProvider("http://127.0.0.1:6969", nil)
	store := account.FileStore{Dir: "./sessions"}
	reader := bufio.NewReader(os.Stdin)

	fmt.Print("Apple ID (email): ")
	email, _ := reader.ReadString('\n')
	email = strings.TrimSpace(email)

	var acc *account.Account

	if session, err := store.Load(email); err == nil {
		acc, err = account.Restore(session, provider)
		if err != nil {
			return err
		}
		fmt.Println("[✓] Loaded saved session")
	} else {
		fmt.Print("Password: ")
		pw, err := term.ReadPassword(int(os.Stdin.Fd()))
		fmt.Println()
		if err != nil {
			return err
		}
		acc = account.New(email, provider)
		state, err := acc.Login(ctx, string(pw))
		if err != nil && state != account.TwoFactorRequired {
			return err
		}
		if state == account.TwoFactorRequired {
			if err := handle2FA(ctx, acc, reader); err != nil {
				return err
			}
		}
		session, err := acc.Session()
		if err != nil {
			return err
		}
		if err := store.Save(session); err != nil {
			fmt.Fprintln(os.Stderr, "warn: could not save session:", err)
		}
		fmt.Println("[✓] Login successful")
	}

	fmt.Print("Base64 private key: ")
	keyB64, _ := reader.ReadString('\n')
	keyB64 = strings.TrimSpace(keyB64)

	source, err := accessory.NewFixed([]string{keyB64})
	if err != nil {
		return fmt.Errorf("load key: %w", err)
	}

	fmt.Println("[~] Fetching reports for the last 24 hours...")
	to := time.Now()
	from := to.Add(-24 * time.Hour)
	locs, err := reports.NewClient(acc).Fetch(ctx, source, from, to)
	if err != nil {
		return err
	}

	if len(locs) == 0 {
		fmt.Println("No reports found.")
		return nil
	}

	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	return enc.Encode(locs)
}

func handle2FA(ctx context.Context, acc *account.Account, reader *bufio.Reader) error {
	fmt.Print("2FA method [trusted/sms] (trusted): ")
	method, _ := reader.ReadString('\n')
	method = strings.TrimSpace(method)
	if method == "" {
		method = "trusted"
	}
	switch method {
	case "trusted":
		if err := acc.RequestTrustedDevice2FA(ctx); err != nil {
			return err
		}
		fmt.Print("Verification code: ")
		code, _ := reader.ReadString('\n')
		_, err := acc.SubmitTrustedDevice2FA(ctx, strings.TrimSpace(code))
		return err
	case "sms":
		phones, err := acc.TrustedPhoneNumbers(ctx)
		if err != nil {
			return err
		}
		for i, p := range phones {
			fmt.Printf("  %d: %s\n", i+1, p.NumberWithDialCode)
		}
		fmt.Print("Phone number [1]: ")
		sel, _ := reader.ReadString('\n')
		sel = strings.TrimSpace(sel)
		idx := 0
		if sel != "" {
			fmt.Sscan(sel, &idx)
			idx--
		}
		if err := acc.RequestSMS2FA(ctx, phones[idx].ID); err != nil {
			return err
		}
		fmt.Print("SMS code: ")
		code, _ := reader.ReadString('\n')
		_, err = acc.SubmitSMS2FA(ctx, phones[idx].ID, strings.TrimSpace(code))
		return err
	default:
		return fmt.Errorf("unknown 2FA method %q", method)
	}
}
