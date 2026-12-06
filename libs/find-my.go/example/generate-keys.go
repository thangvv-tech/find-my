//go:build ignore

package main

import (
	"bufio"
	"fmt"
	"os"
	"strconv"
	"strings"

	"github.com/thangvv-tech/find-my-go/keygen"
)

func main() {
	reader := bufio.NewReader(os.Stdin)

	fmt.Print("Device name/prefix: ")
	prefix, _ := reader.ReadString('\n')
	prefix = strings.TrimSpace(prefix)

	fmt.Print("Number of keys [12]: ")
	countStr, _ := reader.ReadString('\n')
	countStr = strings.TrimSpace(countStr)
	count := 12
	if countStr != "" {
		if n, err := strconv.Atoi(countStr); err == nil {
			count = n
		}
	}

	result, err := keygen.GenerateKeys(keygen.Options{
		Count:     count,
		Prefix:    prefix,
		OutputDir: "./output",
	})
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}

	fmt.Printf("[✓] Generated %d keys with prefix %q\n", result.Count, result.Prefix)
	fmt.Printf("    Output: %s/\n", result.OutputDir)
	fmt.Printf("      %s_keyfile      — binary firmware flash file\n", result.Prefix)
	fmt.Printf("      %s.keys         — private keys (keep secret)\n", result.Prefix)
	fmt.Printf("      %s_keys.yaml    — macless-haystack config\n", result.Prefix)
	fmt.Printf("      %s_devices.json — backend device config\n", result.Prefix)
}
