package apple

import (
	"bytes"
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
	x := new(big.Int).SetBytes(hash(salt, password))
	v := new(big.Int).Exp(srpG, x, srpN)
	b := big.NewInt(37)
	k := new(big.Int).SetBytes(hash(pad(srpN), pad(srpG)))
	gb := new(big.Int).Exp(srpG, b, srpN)
	serverPublic := new(big.Int).Mul(k, v)
	serverPublic.Add(serverPublic, gb)
	serverPublic.Mod(serverPublic, srpN)

	proof, clientKey, err := client.Proof("u@example.com", password, salt, pad(serverPublic))
	if err != nil || len(proof) != 32 {
		t.Fatalf("proof=%x err=%v", proof, err)
	}
	u := new(big.Int).SetBytes(hash(pad(client.A), pad(serverPublic)))
	avu := new(big.Int).Exp(v, u, srpN)
	avu.Mul(avu, client.A)
	avu.Mod(avu, srpN)
	serverSecret := new(big.Int).Exp(avu, b, srpN)
	serverKey := hash(pad(serverSecret))
	if !bytes.Equal(clientKey, serverKey) {
		t.Fatalf("session keys differ\nclient=%x\nserver=%x", clientKey, serverKey)
	}
}
