import { createHash } from 'crypto';
import { KeyPair } from '../crypto/keys';
import { decryptAESGCM } from '../crypto/aes';

/**
 * Represents a decrypted Find My location report.
 */
export class LocationReport {
    /**
     * @param latitude - The GPS latitude.
     * @param longitude - The GPS longitude.
     * @param accuracy - The accuracy radius in meters.
     * @param timestamp - The UNIX timestamp of the report.
     * @param confidence - Apple's confidence score for this location.
     * @param batteryLevel - Battery status inferred from the status byte (0: OK, 1: Medium, 2: Low, 3: Critical).
     */
    constructor(
        public readonly latitude: number,
        public readonly longitude: number,
        public readonly accuracy: number,
        public readonly timestamp: number,
        public readonly confidence: number,
        public readonly batteryLevel?: number,
    ) {}

    /**
     * Decrypts a base64 encoded location payload returned by Apple's servers.
     *
     * @param payloadB64 - The raw base64 string payload.
     * @param keyPair - The KeyPair used to advertise the device.
     * @returns A parsed LocationReport object.
     * @throws {Error} If the payload is too short or decryption fails.
     */
    static decrypt(payloadB64: string, keyPair: KeyPair): LocationReport {
        let payload = Buffer.from(payloadB64, 'base64');
        let timestamp = 0;

        // The payload from acsnservice/fetch has the first 4 bytes as the timestamp
        // (CoreData timestamp: seconds since Jan 1 2001).
        if (payload.length >= 88) {
            const coreDataTimestamp = payload.readUInt32BE(0);
            timestamp = (coreDataTimestamp + 978307200) * 1000; // Convert to UNIX ms

            if (payload.length > 88) {
                // Apple sometimes inserts an extra byte at index 4 (making it 89 bytes).
                // Strip it to keep the payload aligned to 88 bytes total.
                payload = Buffer.concat([payload.subarray(0, 4), payload.subarray(5)]);
            }

            // Strip the 4-byte prefix so the rest of the parsing works
            payload = payload.subarray(4);
        }

        // Payload structure:
        // byte 0: version
        // byte 1 to 58: ephemeral public key
        // byte 58 to 68: encrypted payload
        // byte 68 to 84: auth tag

        if (payload.length < 84) {
            throw new Error(`Payload too short to decrypt: ${payload.length} bytes`);
        }

        const ephemeralPublicKey = payload.subarray(1, 58);
        const sharedSecret = keyPair.dhExchange(ephemeralPublicKey);

        // Key Derivation: SHA256(shared_secret + 00000001 + ephemeral_pub_key)
        const hash = createHash('sha256');
        hash.update(sharedSecret);
        hash.update(Buffer.from('00000001', 'hex'));
        hash.update(ephemeralPublicKey);

        const symmetricKey = hash.digest();
        const aesKey = symmetricKey.subarray(0, 16);
        const iv = symmetricKey.subarray(16, 32);

        const ciphertext = payload.subarray(58, 68);
        const tag = payload.subarray(68);

        const decryptedData = decryptAESGCM(aesKey, iv, tag, ciphertext);

        const latInt = decryptedData.readInt32BE(0);
        const lonInt = decryptedData.readInt32BE(4);
        const accuracy = decryptedData.readUInt8(8);
        const status = decryptedData.readUInt8(9);

        // Macless Haystack encodes battery status in the highest 2 bits of the status byte
        // 0=Full, 1=Medium, 2=Low, 3=Critical — status=0 is valid (Full), not "absent"
        const batteryLevel = status >> 6;

        return new LocationReport(
            latInt / 10000000.0,
            lonInt / 10000000.0,
            accuracy,
            timestamp, // Extracted from payload prefix
            status,
            batteryLevel,
        );
    }
}
