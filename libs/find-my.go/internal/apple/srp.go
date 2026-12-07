package apple

import (
	"crypto/rand"
	"crypto/sha256"
	"fmt"
	"math/big"
)

var srpN, _ = new(big.Int).SetString("AC6BDB41324A9A9BF166DE5E1389582FAF72B6651987EE07FC3192943DB56050A37329CBB4A099ED8193E0757767A13DD52312AB4B03310DCD7F48A9DA04FD50E8083969EDB767B0CF6095179A163AB3661A05FBD5FAAAE82918A9962F0B93B855F97993EC975EEAA80D740ADBF4FF747359D041D5C33EA71D281E446B14773BCA97B43A23FB801676BD207A436C6481F1D2B9078717461A5B9D32E688F87748544523B524B0D57D5EA77A2775D2ECFA032CFBDBF52FB3786160279004E57AE6AF874E7303CE53299CCC041C7BC308D82A5698F3A8D0C38271AE35F8E9DBFBB694B5C803D89F7AE435DE236D525F54759B65E372FCD68EF20FA7111F9E4AFF73", 16)
var srpG = big.NewInt(2)

// SRPClient implements Apple's 2048-bit SHA-256 SRP-6a client flow.
type SRPClient struct{ a, A *big.Int }

func NewSRPClient() (*SRPClient, error) {
	a, err := rand.Int(rand.Reader, srpN)
	if err != nil {
		return nil, err
	}
	if a.Sign() == 0 {
		a.SetInt64(1)
	}
	return &SRPClient{a: a, A: new(big.Int).Exp(srpG, a, srpN)}, nil
}

func (c *SRPClient) Public() []byte { return pad(c.A) }

// Proof derives Apple GSA's SRP-6a M1 and session key from a pre-derived password.
func (c *SRPClient) Proof(username string, password, salt, serverPublic []byte) ([]byte, []byte, error) {
	B := new(big.Int).SetBytes(serverPublic)
	if B.Sign() == 0 || new(big.Int).Mod(B, srpN).Sign() == 0 {
		return nil, nil, fmt.Errorf("invalid SRP server public key")
	}

	// GSA omits the identity from x: H(s | H(":" | password)).
	x := new(big.Int).SetBytes(hash(salt, hash([]byte(":"), password)))
	k := new(big.Int).SetBytes(hash(bigBytes(srpN), pad(srpG)))
	u := new(big.Int).SetBytes(hash(pad(c.A), pad(B)))
	gx := new(big.Int).Exp(srpG, x, srpN)
	base := new(big.Int).Mul(k, gx)
	base.Sub(B, base)
	base.Mod(base, srpN)
	exponent := new(big.Int).Mul(u, x)
	exponent.Add(exponent, c.a)
	shared := new(big.Int).Exp(base, exponent, srpN)
	key := hash(bigBytes(shared))

	// GSA M1: H(H(N) xor H(PAD(g)) | H(username) | s | A | B | K).
	hn, hg := hash(bigBytes(srpN)), hash(pad(srpG))
	xor := make([]byte, len(hn))
	for i := range xor {
		xor[i] = hn[i] ^ hg[i]
	}
	proof := hash(xor, hash([]byte(username)), salt, bigBytes(c.A), bigBytes(B), key)
	return proof, key, nil
}

func hash(parts ...[]byte) []byte {
	h := sha256.New()
	for _, p := range parts {
		h.Write(p)
	}
	return h.Sum(nil)
}

func bigBytes(value *big.Int) []byte {
	return value.Bytes()
}

func pad(value *big.Int) []byte { result := make([]byte, 256); value.FillBytes(result); return result }
