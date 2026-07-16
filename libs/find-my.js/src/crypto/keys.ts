import { createECDH, createHash, randomBytes } from 'crypto';
import { x963Kdf } from './x963-kdf';

/**
 * Defines the type of a Find My KeyPair.
 */
export enum KeyPairType {
    UNKNOWN = 0,
    PRIMARY = 1,
    SECONDARY = 2,
}

// Elliptic Curve SECP224R1 parameters
const P224_N = 0xffffffffffffffffffffffffffff16a2e0b8f03e13dd29455c5c2a3dn;

/**
 * Converts a buffer into a BigInt.
 */
function bufferToBigInt(buffer: Buffer): bigint {
    return BigInt('0x' + buffer.toString('hex'));
}

/**
 * Converts a BigInt into a zero-padded buffer of the specified length.
 */
function bigIntToBuffer(value: bigint, length: number): Buffer {
    let hex = value.toString(16);
    if (hex.length % 2 !== 0) {
        hex = '0' + hex;
    }
    const buffer = Buffer.from(hex, 'hex');
    if (buffer.length < length) {
        return Buffer.concat([Buffer.alloc(length - buffer.length, 0), buffer]);
    }
    return buffer.subarray(buffer.length - length);
}

/**
 * Derives a Pairing Secret Key using the provided private key and shared secret.
 *
 * @param privateKey - The 28-byte private key.
 * @param sharedSecret - The shared secret (sk) established via ECDH.
 * @returns The derived 28-byte pairing secret key.
 */
export function derivePairingSecretKey(privateKey: Buffer, sharedSecret: Buffer): Buffer {
    const privateKeyInt = bufferToBigInt(privateKey);

    const derivationData = x963Kdf(sharedSecret, Buffer.from('diversify'), 72);
    const u = (bufferToBigInt(derivationData.subarray(0, 36)) % (P224_N - 1n)) + 1n;
    const v = (bufferToBigInt(derivationData.subarray(36, 72)) % (P224_N - 1n)) + 1n;

    const derivedKeyInt = (u * privateKeyInt + v) % P224_N;
    return bigIntToBuffer(derivedKeyInt, 28);
}

/**
 * Represents an Elliptic Curve (secp224r1) Key Pair used in Find My accessories.
 */
export class KeyPair {
    private readonly ecdh;
    public readonly keyType: KeyPairType;
    public name?: string;

    /**
     * Initializes a KeyPair from an existing private key.
     *
     * @param privateKey - The 28-byte private key.
     * @param keyType - The classification of this key pair.
     * @param name - Optional label for this key.
     */
    constructor(privateKey: Buffer, keyType: KeyPairType = KeyPairType.UNKNOWN, name?: string) {
        if (privateKey.length !== 28) {
            throw new Error('Private key must be exactly 28 bytes for SECP224R1 curve.');
        }
        this.ecdh = createECDH('secp224r1');
        this.ecdh.setPrivateKey(privateKey);
        this.keyType = keyType;
        this.name = name;
    }

    /**
     * Generates a completely new, random KeyPair.
     *
     * @returns A freshly generated KeyPair.
     */
    static new(): KeyPair {
        return new KeyPair(randomBytes(28));
    }

    /**
     * Reconstructs a KeyPair from a base64 encoded private key string.
     *
     * @param privateKeyB64 - The base64 string representing the private key.
     * @returns The restored KeyPair instance.
     */
    static fromB64(privateKeyB64: string): KeyPair {
        return new KeyPair(Buffer.from(privateKeyB64, 'base64'));
    }

    /** Returns the raw private key buffer. */
    get privateKeyBytes(): Buffer {
        return this.ecdh.getPrivateKey();
    }

    /** Returns the base64 encoded private key. */
    get privateKeyB64(): string {
        return this.privateKeyBytes.toString('base64');
    }

    /**
     * Returns the advertisement key bytes.
     * This is the X coordinate (28 bytes) of the uncompressed public key.
     */
    get advKeyBytes(): Buffer {
        return this.ecdh.getPublicKey().subarray(1, 29);
    }

    /** Returns the base64 encoded advertisement key. */
    get advKeyB64(): string {
        return this.advKeyBytes.toString('base64');
    }

    /** Returns the SHA-256 hash of the advertisement key bytes. */
    get hashedAdvKeyBytes(): Buffer {
        const hash = createHash('sha256');
        hash.update(this.advKeyBytes);
        return hash.digest();
    }

    /** Returns the base64 encoded SHA-256 hash of the advertisement key bytes. */
    get hashedAdvKeyB64(): string {
        return this.hashedAdvKeyBytes.toString('base64');
    }

    /**
     * Performs a Diffie-Hellman key exchange with another party.
     *
     * @param otherPubKeyUncompressed - The other party's uncompressed public key buffer (0x04 + X + Y).
     * @returns The established shared secret buffer.
     */
    dhExchange(otherPubKeyUncompressed: Buffer): Buffer {
        return this.ecdh.computeSecret(otherPubKeyUncompressed);
    }

    /**
     * Computes the Bluetooth MAC address corresponding to this KeyPair.
     * Apple devices rotate MAC addresses along with keys to prevent tracking.
     *
     * @returns The string representation of the MAC address.
     */
    get macAddress(): string {
        const advBytes = this.advKeyBytes;
        // The first byte of the MAC is constructed by forcing the two most significant bits to 1 (Random Static Address)
        const firstByte = advBytes[0] | 0b11000000;
        const macBytes = Buffer.concat([Buffer.from([firstByte]), advBytes.subarray(1, 6)]);
        return Array.from(macBytes)
            .map((byte) => byte.toString(16).padStart(2, '0').toUpperCase())
            .join(':');
    }
}
