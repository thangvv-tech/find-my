import { derivePairingSecretKey, KeyPair, KeyPairType } from '../crypto/keys';
import { x963Kdf } from '../crypto/x963-kdf';

/**
 * Represents an authentic Apple Find My accessory (e.g., AirTag) that uses
 * continuously rotating cryptographic keys based on a master secret.
 */
export class FindMyAccessory {
    /**
     * Initializes a standard rotating accessory.
     *
     * @param masterKey - The 28-byte master private key.
     * @param primarySharedSecret - The 32-byte shared secret (skn) for the primary rolling key.
     * @param secondarySharedSecret - The 32-byte shared secret (sks) for the secondary rolling key.
     * @throws {Error} If any of the cryptographic buffers have incorrect lengths.
     */
    constructor(
        public readonly masterKey: Buffer,
        public readonly primarySharedSecret: Buffer,
        public readonly secondarySharedSecret: Buffer,
    ) {
        if (
            masterKey.length !== 28 ||
            primarySharedSecret.length !== 32 ||
            secondarySharedSecret.length !== 32
        ) {
            throw new Error(
                'Invalid buffer lengths for FindMyAccessory. Expected: master (28), primary (32), secondary (32).',
            );
        }
    }

    /**
     * Generates the rolling KeyPairs active at a specific time index.
     * Note: This implementation computes the keys from index 0 iteratively and is not cached.
     *
     * @param index - The time-based index (typically increments every 15 minutes).
     * @returns An array containing the primary and secondary KeyPairs for the given index.
     */
    keysAt(index: number): KeyPair[] {
        let currentSkn: Buffer = this.primarySharedSecret;
        let currentSks: Buffer = this.secondarySharedSecret;

        // Iteratively derive the shared secrets up to the current index
        for (let i = 0; i < index; i++) {
            currentSkn = x963Kdf(currentSkn, Buffer.from('update'), 32);
            // Roll secondary key every 24 hours (96 periods of 15 minutes)
            if (i % 96 === 0 && i !== 0) {
                currentSks = x963Kdf(currentSks, Buffer.from('update'), 32);
            }
        }

        const primaryPrivateKey = derivePairingSecretKey(this.masterKey, currentSkn);
        const secondaryPrivateKey = derivePairingSecretKey(this.masterKey, currentSks);

        return [
            new KeyPair(primaryPrivateKey, KeyPairType.PRIMARY),
            new KeyPair(secondaryPrivateKey, KeyPairType.SECONDARY),
        ];
    }
}

/**
 * Represents a simulated OpenHaystack-style accessory that cycles through
 * a fixed, predefined list of static private keys rather than mathematically rolling them.
 */
export class FixedRollingKeyPairAccessory {
    private keys: KeyPair[];

    /**
     * Initializes the accessory with a list of static keys.
     *
     * @param privateKeysB64 - An array of base64-encoded 28-byte private keys.
     */
    constructor(privateKeysB64: string[]) {
        this.keys = privateKeysB64.map((b64) => KeyPair.fromB64(b64));
    }

    /**
     * Retrieves the KeyPair active at a specific time index.
     * Cycles through the provided fixed keys using modulo arithmetic.
     *
     * @param index - The time-based index.
     * @returns An array containing the single active KeyPair for the given index.
     */
    keysAt(index: number): KeyPair[] {
        if (this.keys.length === 0) return [];
        return [this.keys[index % this.keys.length]];
    }
}
