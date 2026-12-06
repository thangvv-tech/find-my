// Package apple holds private Apple wire-format helpers.
package apple

import (
	"bytes"
	"fmt"
	"strings"

	"howett.net/plist"
)

// DecodePlist decodes XML or binary Apple property lists into value.
func DecodePlist(data []byte, value any) error {
	data = bytes.TrimRight(data, "\x00")
	if len(data) == 0 {
		return fmt.Errorf("empty plist")
	}
	if !bytes.HasPrefix(data, []byte("bplist")) && !bytes.Contains(data, []byte("<plist")) {
		data = []byte(`<?xml version="1.0" encoding="UTF-8"?><plist version="1.0">` + string(data) + `</plist>`)
	}
	_, err := plist.Unmarshal(data, value)
	if err != nil {
		return fmt.Errorf("decode plist: %w", err)
	}
	return nil
}

// EncodePlist encodes Apple XML plist request data.
func EncodePlist(value any) ([]byte, error) {
	data, err := plist.Marshal(value, plist.XMLFormat)
	if err != nil {
		return nil, fmt.Errorf("encode plist: %w", err)
	}
	return data, nil
}

// String gets a required string-like plist field without exposing raw payloads.
func String(values map[string]any, key string) string {
	value, _ := values[key].(string)
	return strings.TrimSpace(value)
}
