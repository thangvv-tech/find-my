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
	// ErrDeviceApprovalRequired reports that Apple sent a "new device sign-in" notification
	// and is waiting for the user to tap Allow before completing MobileMe login.
	ErrDeviceApprovalRequired = errors.New("Apple device approval pending: tap Allow on your trusted device")
)
