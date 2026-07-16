process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import * as fs from 'fs';
import chalk from 'chalk';
import { input, password, select } from '@inquirer/prompts';
import {
    AppleAccount,
    RemoteAnisetteProvider,
    ReportsFetcher,
    LoginState,
    KeyPair,
} from '../src';

async function main() {
    console.log(chalk.blue.bold('🚀 Starting FindMy.js E2E Example'));

    console.log(chalk.gray('[1/5] Initializing Anisette Provider...'));
    const anisette = new RemoteAnisetteProvider('http://localhost:6969');
    const sessionDir = './sessions';

    const username = await input({ message: 'Enter Apple ID (Email):' });
    if (!username) {
        console.log(chalk.red('Username is required.'));
        return;
    }

    let account = AppleAccount.loadSession(sessionDir, username, anisette);

    try {
        if (account) {
            console.log(chalk.gray('[2/5] Loading saved Apple Account session...'));
            console.log(chalk.green.bold('✅ Session loaded successfully!'));
            console.log(chalk.gray('[3/5] Skipping login...'));
        } else {
            console.log(chalk.gray('[2/5] Setting up Apple Account...'));
            account = new AppleAccount(anisette, username);

            const userPassword = await password({ message: 'Enter Password:', mask: '*' });

            console.log(chalk.gray('[3/5] Attempting Login...'));
            const state = await account.login(userPassword);

            if (state === LoginState.REQUIRE_2FA) {
                console.log(chalk.yellow.bold('⚠️ 2FA is required to continue.'));

                const method = await select({
                    message: 'Choose 2FA method:',
                    choices: [
                        { name: 'Trusted Device (Push Notification)', value: 'trusted_device' },
                        { name: 'SMS (Text Message)', value: 'sms' },
                    ],
                });

                let finalState: LoginState = state;

                if (method === 'trusted_device') {
                    console.log(chalk.gray('Requesting 2FA prompt on your Trusted Devices...'));
                    await account.requestTrustedDevice2FA();
                    const code = await input({
                        message: 'Enter the 6-digit code from your device:',
                    });
                    finalState = await account.submitTrustedDevice2FA(code.trim());
                } else if (method === 'sms') {
                    console.log(chalk.gray('Fetching trusted phone numbers...'));
                    const phoneNumbers = await account.getTrustedPhoneNumbers();

                    if (phoneNumbers.length === 0) {
                        console.log(chalk.red('No trusted phone numbers found on this account.'));
                        return;
                    }

                    const phoneChoices = phoneNumbers.map((phone) => ({
                        name: `${phone.numberWithDialCode} (${phone.pushMode})`,
                        value: phone.id,
                    }));

                    const phoneId = await select({
                        message: 'Select a phone number to receive the SMS:',
                        choices: phoneChoices,
                    });

                    console.log(chalk.gray(`Requesting SMS 2FA to selected phone...`));
                    await account.requestSms2FA(phoneId);

                    const code = await input({ message: 'Enter SMS 2FA Code:' });
                    finalState = await account.submitSms2FA(phoneId, code.trim());
                }

                if (finalState !== LoginState.LOGGED_IN) {
                    console.log(chalk.red.bold('❌ 2FA failed or incomplete.'));
                    return;
                }
            }

            console.log(chalk.green.bold('✅ Logged in successfully!'));
            console.log(chalk.gray(`      Saving session to ${sessionDir}...`));
            account.saveSession(sessionDir);
        }

        const privKeyInput = await input({
            message: 'Enter Accessory Private Key (Base64) OR Path to JSON file:',
        });
        const privKey = privKeyInput.trim();

        if (!privKey) {
            console.log(chalk.red('Key input is required to fetch location reports.'));
            return;
        }

        const allKeys: any[] = [];
        if (privKey.endsWith('.json') || privKey.includes('{') || privKey.includes('[')) {
            try {
                const content = fs.existsSync(privKey) ? fs.readFileSync(privKey, 'utf8') : privKey;
                const parsed = JSON.parse(content);
                // Handle macless-haystack output format (array of objects)
                const device = Array.isArray(parsed) ? parsed[0] : parsed;
                if (device.privateKey) {
                    allKeys.push(device.privateKey);
                }
                if (Array.isArray(device.additionalKeys)) {
                    allKeys.push(...device.additionalKeys);
                }
            } catch {
                console.log(
                    chalk.red('Failed to parse JSON file/content. Falling back to single key.'),
                );
                allKeys.push(privKey);
            }
        } else {
            allKeys.push(privKey);
        }

        console.log(chalk.gray(`[4/5] Setting up Accessory with ${allKeys.length} keys...`));
        // We bypass FixedRollingKeyPairAccessory and map directly to KeyPairs
        // because we want to query ALL keys simultaneously, not just the active one
        const keysToFetch = allKeys.map((k) => {
            return KeyPair.fromB64(k);
        });

        console.log(chalk.gray('[5/5] Fetching location reports...'));
        const fetcher = new ReportsFetcher(account);

        const endDate = Date.now();
        const startDate = endDate - 7 * 24 * 60 * 60 * 1000; // 7 days ago

        const reports = await fetcher.fetchReports(keysToFetch, startDate, endDate);
        reports.sort((a, b) => b.timestamp - a.timestamp); // Sort by newest first

        console.log(chalk.green(`🎉 Found ${reports.length} reports!`));
        for (const report of reports) {
            const timeStr = new Date(report.timestamp).toLocaleString();
            let batteryStr = 'Unknown';
            if (report.batteryLevel !== undefined) {
                const states = ['Full', 'Medium', 'Low', 'Critical'];
                batteryStr = states[report.batteryLevel] || 'Unknown';
            }
            
            console.log(
                chalk.cyan(
                    `📍 Lat: ${report.latitude.toFixed(6)}, Lon: ${report.longitude.toFixed(6)}, Acc: ${report.accuracy}m | 🔋 ${batteryStr} | 🕒 ${timeStr}`,
                ),
            );
        }
    } catch (err: any) {
        console.error(chalk.red.bold('❌ Error running example:'), chalk.red(err.message));
        if (err.response?.data) {
            console.error(
                chalk.yellow('Response Data:'),
                JSON.stringify(err.response.data, null, 2),
            );
        }
    }
}

main();
