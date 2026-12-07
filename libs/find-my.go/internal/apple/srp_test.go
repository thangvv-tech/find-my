package apple

import (
	"bytes"
	"fmt"
	"math/big"
	"testing"
)

func TestSRPClientMatchesServerSessionKey(t *testing.T) {
	client, err := NewSRPClient()
	if err != nil {
		t.Fatal(err)
	}
	password := []byte("derived-password")
	salt := []byte("salt")
	x := new(big.Int).SetBytes(hash(salt, hash([]byte(":"), password)))
	v := new(big.Int).Exp(srpG, x, srpN)
	b := big.NewInt(37)
	k := new(big.Int).SetBytes(hash(bigBytes(srpN), pad(srpG)))
	gb := new(big.Int).Exp(srpG, b, srpN)
	serverPublic := new(big.Int).Mul(k, v)
	serverPublic.Add(serverPublic, gb)
	serverPublic.Mod(serverPublic, srpN)

	proof, clientKey, err := client.Proof("u@example.com", password, salt, bigBytes(serverPublic))
	if err != nil || len(proof) != 32 {
		t.Fatalf("proof=%x err=%v", proof, err)
	}
	u := new(big.Int).SetBytes(hash(pad(client.A), pad(serverPublic)))
	avu := new(big.Int).Exp(v, u, srpN)
	avu.Mul(avu, client.A)
	avu.Mod(avu, srpN)
	serverSecret := new(big.Int).Exp(avu, b, srpN)
	serverKey := hash(bigBytes(serverSecret))
	if !bytes.Equal(clientKey, serverKey) {
		t.Fatalf("session keys differ\nclient=%x\nserver=%x", clientKey, serverKey)
	}
}

func TestGSAProofMatchesJSReference(t *testing.T) {
	client := &SRPClient{a: big.NewInt(123456789)}
	client.A = new(big.Int).Exp(srpG, client.a, srpN)
	salt := []byte{0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff}
	serverPublic := append([]byte{0x31}, bytes.Repeat([]byte{0x11}, 255)...)
	proof, key, err := client.Proof("user@example.com", []byte("derived-password"), salt, serverPublic)
	if err != nil {
		t.Fatal(err)
	}
	if got, want := fmt.Sprintf("%x", proof), "bfbc32aad005fcc404e7463a249856bcbbba759deba3da8cf43433a9cf37efd3"; got != want {
		t.Fatalf("M1=%s want %s", got, want)
	}
	if got, want := fmt.Sprintf("%x", key), "b32b4b5f4b32665acab986bd889bc2bc20389d73b747cf41709f9e3ae47251e6"; got != want {
		t.Fatalf("K=%s want %s", got, want)
	}
}
