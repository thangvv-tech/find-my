package account

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
)

// Session is persisted authentication state. It intentionally excludes passwords and 2FA codes.
type Session struct {
	Email            string `json:"email"`
	DSID             string `json:"dsid"`
	SearchPartyToken string `json:"searchPartyToken"`
	ADSID            string `json:"adsid,omitempty"`
	IDMSToken        string `json:"idmsToken,omitempty"`
	IDMSPET          string `json:"idmsPet,omitempty"`
	ClientID         string `json:"clientID"`
	DeviceID         string `json:"deviceID"`
}

// Store persists sessions.
type Store interface {
	Save(Session) error
	Load(email string) (Session, error)
	Delete(email string) error
}

// FileStore stores each session as a private JSON file in Dir.
type FileStore struct {
	Dir string
}

// Save atomically writes a session with permissions restricted to its owner.
func (s FileStore) Save(session Session) error {
	if s.Dir == "" || session.Email == "" {
		return fmt.Errorf("save session: %w", ErrInvalidSession)
	}
	if err := os.MkdirAll(s.Dir, 0o700); err != nil {
		return fmt.Errorf("create session directory: %w", err)
	}
	payload, err := json.Marshal(session)
	if err != nil {
		return fmt.Errorf("encode session: %w", err)
	}
	tmp, err := os.CreateTemp(s.Dir, ".session-*")
	if err != nil {
		return fmt.Errorf("create temporary session: %w", err)
	}
	tmpName := tmp.Name()
	defer os.Remove(tmpName)
	if err := tmp.Chmod(0o600); err != nil {
		tmp.Close()
		return fmt.Errorf("restrict session permissions: %w", err)
	}
	if _, err := tmp.Write(payload); err != nil {
		tmp.Close()
		return fmt.Errorf("write session: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("close session: %w", err)
	}
	if err := os.Rename(tmpName, s.path(session.Email)); err != nil {
		return fmt.Errorf("replace session: %w", err)
	}
	return nil
}

// Load reads a stored session. It returns os.ErrNotExist if no session exists.
func (s FileStore) Load(email string) (Session, error) {
	if s.Dir == "" || email == "" {
		return Session{}, fmt.Errorf("load session: %w", ErrInvalidSession)
	}
	payload, err := os.ReadFile(s.path(email))
	if err != nil {
		return Session{}, fmt.Errorf("read session: %w", err)
	}
	var session Session
	if err := json.Unmarshal(payload, &session); err != nil {
		return Session{}, fmt.Errorf("decode session: %w", errors.Join(ErrInvalidSession, err))
	}
	if session.Email != email {
		return Session{}, fmt.Errorf("load session: %w", ErrInvalidSession)
	}
	return session, nil
}

// Delete removes a stored session. Returns nil if session does not exist.
func (s FileStore) Delete(email string) error {
	if s.Dir == "" || email == "" {
		return fmt.Errorf("delete session: %w", ErrInvalidSession)
	}
	err := os.Remove(s.path(email))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	return err
}

func (s FileStore) path(email string) string {
	digest := sha256.Sum256([]byte(email))
	return filepath.Join(s.Dir, hex.EncodeToString(digest[:])+".json")
}
