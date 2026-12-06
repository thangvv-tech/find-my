// Package account manages Apple account authentication and sessions.
package account

import "errors"

var (
	// ErrTwoFactorRequired reports that an account needs a 2FA challenge.
	ErrTwoFactorRequired = errors.New("two-factor authentication required")
	// ErrUnauthorized reports rejected Apple authentication credentials.
	ErrUnauthorized = errors.New("unauthorized")
	// ErrInvalidSession reports malformed or incomplete persisted session data.
	ErrInvalidSession = errors.New("invalid session")
)
