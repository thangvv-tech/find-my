import { createHash } from 'crypto';

/**
 * Performs a single pass of the X9.63 Key Derivation Function (KDF) using SHA-256.
 * Equivalent to cryptography.hazmat.primitives.kdf.x963kdf.X963KDF in Python.
 *
 * @param secret - The shared secret (Z) to derive key material from.
 * @param sharedInfo - Shared information appended to the hash input.
 * @param length - The desired length of the derived key in bytes.
 * @returns The derived key buffer of the requested length.
 */
export function x963Kdf(secret: Buffer, sharedInfo: Buffer, length: number): Buffer {
    // According to SEC 1: Elliptic Curve Cryptography (Section 3.6.1)
    // KDF(Z, sData, keyDataLen)
    const blocksCount = Math.ceil(length / 32); // SHA-256 hash size is 32 bytes
    let derivedKey = Buffer.alloc(0);

    for (let i = 1; i <= blocksCount; i++) {
        const counter = Buffer.alloc(4);
        counter.writeUInt32BE(i, 0);

        const hash = createHash('sha256');
        hash.update(secret);
        hash.update(counter);
        hash.update(sharedInfo);

        derivedKey = Buffer.concat([derivedKey, hash.digest()]);
    }

    return derivedKey.subarray(0, length);
}
