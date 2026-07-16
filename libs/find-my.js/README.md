# FindMy.js 🔍

[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue.svg)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

FindMy.js is an unofficial Node.js library to interact with Apple's Find My network (Search Party). It allows you to authenticate with Apple, establish secure sessions, and fetch highly encrypted location reports from offline tracking devices (like AirTags and OpenHaystack accessories).

> **Disclaimer**: This project is for educational and research purposes only. It is not affiliated with, endorsed by, or sponsored by Apple Inc. Use at your own risk.

## ✨ Features

- **Full SRP Authentication**: Logs in directly to Apple's GrandSlam (GSA) servers using Secure Remote Password (SRP) protocol.
- **Two-Factor Authentication (2FA)**: Fully supports interactive Trusted Device (Push) and SMS-based 2FA.
- **End-to-End Decryption**: Implements SECP224R1 ECDH, X9.63 KDF, and AES-128-GCM to decrypt encrypted location reports.
- **Rolling Keys**: Supports rolling cryptographic keys mirroring how authentic Apple AirTags and Find My accessories function.
- **OpenHaystack Support**: Easily fetch location reports from fixed static key accessories (OpenHaystack).

## 📋 Prerequisites

- **Node.js**: v18.0.0 or newer.
- **Apple ID**: An active Apple ID.
- **Anisette Data**: Apple's machine-specific headers. FindMy.js requires a remote Anisette V3 server to be running.

### 🐳 Setting up Anisette-V3 Server

The easiest way to run an Anisette server is using Docker. Run the following command in your terminal to start a local server on port `6969`:

```bash
docker run -d --restart always --name anisette -p 6969:6969 dadoum/anisette-v3-server:latest
```

_Note: The first time you authenticate with Apple, the Anisette server generates a unique Machine ID. If you delete and recreate the container, you will need to delete your saved session (`./sessions`) and log in again, or Apple will reject your token with a `401 Unauthorized` error._

## 🚀 Installation

```bash
npm install find-my.js
```

## ⚡ Quick Start

Here is a quick example of how to use FindMy.js to authenticate and fetch location reports.

```typescript
import {
    AppleAccount,
    RemoteAnisetteProvider,
    FixedRollingKeyPairAccessory,
    ReportsFetcher,
    LoginState,
} from 'find-my.js';

async function main() {
    // 1. Initialize Anisette Provider (Requires an Anisette server running locally)
    const anisette = new RemoteAnisetteProvider('http://127.0.0.1:6969');

    // 2. Setup Apple Account
    const account = new AppleAccount(anisette, 'your.email@icloud.com');

    // 3. Login
    const state = await account.login('your-password');

    // (Handle 2FA if required: account.requestTrustedDevice2FA(), etc.)
    if (state !== LoginState.LOGGED_IN) {
        throw new Error('Authentication failed or requires 2FA.');
    }

    // 4. Setup Accessory (e.g., an OpenHaystack private key in Base64)
    const accessory = new FixedRollingKeyPairAccessory(['BASE64_PRIVATE_KEY_HERE']);

    // 5. Fetch Reports
    const fetcher = new ReportsFetcher(account);
    const keys = accessory.keysAt(0);
    const endDateMs = Date.now();
    const startDateMs = endDateMs - 24 * 60 * 60 * 1000; // Last 24 hours

    const reports = await fetcher.fetchReports(keys, startDateMs, endDateMs);

    reports.forEach((report) => {
        console.log(
            `📍 Lat: ${report.latitude}, Lon: ${report.longitude}, Acc: ${report.accuracy}m`,
        );
    });
}

main();
```

## 📖 API Reference

### `AppleAccount`

The core class for authentication and session management.

- `login(password: string): Promise<LoginState>` - Initiates the SRP authentication.
- `requestTrustedDevice2FA(): Promise<void>` - Pushes a 2FA prompt to your Apple trusted devices.
- `submitTrustedDevice2FA(code: string): Promise<LoginState>` - Submits the 6-digit code.
- `getTrustedPhoneNumbers(): Promise<Array>` - Retrieves the list of trusted phone numbers.
- `requestSms2FA(phoneNumberId: number): Promise<void>` - Requests an SMS 2FA code.
- `submitSms2FA(phoneNumberId: number, code: string): Promise<LoginState>` - Submits the 6-digit SMS code.
- `saveSession(directory: string): void` - Saves the authenticated session to disk.
- `loadSession(directory: string, username: string, anisetteProvider: RemoteAnisetteProvider): AppleAccount | null` - Restores a saved session.

### `ReportsFetcher`

Handles retrieving encrypted location payloads from Apple's gateway and decrypting them.

- `fetchReports(keys: KeyPair[], startDateMs: number, endDateMs: number): Promise<LocationReport[]>`

### `LocationReport`

Represents the decrypted physical location of a device.

- `latitude: number`
- `longitude: number`
- `accuracy: number`
- `timestamp: number`
- `confidence: number`

## 🛠 CLI Example

We provide a fully interactive End-to-End example script utilizing `@inquirer/prompts` to guide you through Authentication, 2FA, and fetching reports. It supports fetching reports for a single base64 private key or fetching multiple keys simultaneously by passing a JSON file.

To run it:

```bash
# Ensure dependencies are installed
npm install

# Run the CLI E2E example
npx tsx example/e2e.ts
```

When prompted for the private key, you can provide either:

- A single Base64 encoded Private Key.
- An absolute/relative path to a JSON file containing keys (e.g., the `TEST_PREFIX_devices.json` generated by OpenHaystack/Macless).

## ⚠️ Error Handling

FindMy.js throws descriptive `Error` instances for both network and cryptographic failures. Standard try-catch blocks are recommended. Common errors include:

- `Email verification failed` (Incorrect Apple ID)
- `Password authentication failed` (Incorrect Password)
- `Payload too short to decrypt` (Corrupted Apple Payload)

## 📄 License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
