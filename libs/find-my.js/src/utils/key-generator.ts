import { ec as EC } from 'elliptic';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface KeyGenerationOptions {
    count: number;
    prefix?: string;
    outputDir?: string;
}

export class KeyGenerator {
    /**
     * Generates rotating P-224 keys for ESP32/nRF firmware
     * Replicates the exact behavior of macless-haystack's generate_keys.py
     */
    static generateKeys(options: KeyGenerationOptions) {
        const { count } = options;
        if (count < 1 || count > 200) {
            throw new Error('Number of keys must be between 1 and 200');
        }

        const prefix = options.prefix || crypto.randomBytes(3).toString('hex').toUpperCase();
        const outputDir = options.outputDir || path.join(process.cwd(), 'output');

        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }

        const ec = new EC('p224');
        const additionalKeys: string[] = [];

        // Output buffers
        const keyfileBuffer = [Buffer.from([count])]; // First byte is nkeys

        const keysFileContent: string[] = [];
        const yamlFileContent: string[] = ['  keys:'];

        let i = 0;
        let mainPrivateKeyB64 = '';

        while (i < count) {
            // Generate 28 bytes (224 bits) random private key
            const privBytes = crypto.randomBytes(28);
            const keyPair = ec.keyFromPrivate(privBytes);
            const pubPoint = keyPair.getPublic();

            // X coordinate as 28 byte buffer
            const advBytes = Buffer.from(pubPoint.getX().toArray('be', 28));

            // Generate Base64
            const privB64 = privBytes.toString('base64');
            const advB64 = advBytes.toString('base64');

            // Hash adv key
            const sha256Hash = crypto.createHash('sha256').update(advBytes).digest();
            const s256B64 = sha256Hash.toString('base64');

            // Apple historically had issues with slashes in the first 7 chars of b64 hashes
            if (s256B64.substring(0, 7).includes('/')) {
                continue;
            }

            // Key is valid!
            i++;

            // Append binary adv key
            keyfileBuffer.push(advBytes);

            if (i < count) {
                additionalKeys.push(privB64);
            } else {
                mainPrivateKeyB64 = privB64; // The last one is the primary
            }

            keysFileContent.push(`Private key: ${privB64}`);
            keysFileContent.push(`Advertisement key: ${advB64}`);
            keysFileContent.push(`Hashed adv key: ${s256B64}`);
            yamlFileContent.push(`    - "${advB64}"`);
        }

        const finalKeyfileBuffer = Buffer.concat(keyfileBuffer);

        // Write .keyfile (Binary)
        fs.writeFileSync(path.join(outputDir, `${prefix}_keyfile`), finalKeyfileBuffer);

        // Write .keys (Text)
        fs.writeFileSync(path.join(outputDir, `${prefix}.keys`), keysFileContent.join('\n'));

        // Write .yaml (Text)
        fs.writeFileSync(path.join(outputDir, `${prefix}_keys.yaml`), yamlFileContent.join('\n'));

        // Write devices.json (Backend standard format)
        const template = {
            name: prefix,
            color: '#3b82f6',
            icon: 'tag',
            privateKeys: [mainPrivateKeyB64, ...additionalKeys]
        };
        fs.writeFileSync(
            path.join(outputDir, `${prefix}_devices.json`),
            JSON.stringify(template, null, 4),
        );

        return {
            outputDir,
            prefix,
            count,
        };
    }

    /**
     * Generates an array of Base64 encoded private keys in memory.
     */
    static generatePrivateKeys(count: number): string[] {
        if (count < 1 || count > 200) {
            throw new Error('Number of keys must be between 1 and 200');
        }

        const ec = new EC('p224');
        const keys: string[] = [];
        let i = 0;

        while (i < count) {
            const privBytes = crypto.randomBytes(28);
            const keyPair = ec.keyFromPrivate(privBytes);
            const advBytes = Buffer.from(keyPair.getPublic().getX().toArray('be', 28));
            const s256B64 = crypto.createHash('sha256').update(advBytes).digest('base64');

            if (s256B64.substring(0, 7).includes('/')) {
                continue;
            }

            i++;
            keys.push(privBytes.toString('base64'));
        }

        return keys;
    }

    /**
     * Reconstructs the binary .keyfile buffer from an array of Base64 private keys.
     */
    static buildKeyfileBuffer(privateKeysBase64: string[]): Buffer {
        const ec = new EC('p224');
        const count = privateKeysBase64.length;
        const keyfileBuffer = [Buffer.from([count])];

        for (const privB64 of privateKeysBase64) {
            const privBytes = Buffer.from(privB64, 'base64');
            const keyPair = ec.keyFromPrivate(privBytes);
            const advBytes = Buffer.from(keyPair.getPublic().getX().toArray('be', 28));
            keyfileBuffer.push(advBytes);
        }

        return Buffer.concat(keyfileBuffer);
    }
}

