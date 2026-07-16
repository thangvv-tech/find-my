import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { Hash, Mode, Srp, util as SrpUtil } from '@foxt/js-srp';
import axios from 'axios';
import { RemoteAnisetteProvider } from '../anisette';
import { AppleAccountSessionState, LoginState } from './types';
import * as plist from 'plist';
import * as bplist from 'bplist-parser';

/**
 * Parses an Apple Plist (either XML or Binary).
 * Automatically wraps raw XML dictionaries with plist tags if missing.
 *
 * @param dataBuffer - The raw buffer or string containing the plist data.
 * @returns The parsed JavaScript object.
 * @throws {Error} If the plist is malformed and cannot be parsed.
 */
function parseApplePlist(dataBuffer: Buffer | string): any {
    const buffer = Buffer.isBuffer(dataBuffer) ? dataBuffer : Buffer.from(dataBuffer);

    // Apple Binary Plist signature is "bplist"
    if (buffer.subarray(0, 6).toString('utf8') === 'bplist') {
        return bplist.parseBuffer(buffer)[0];
    } else {
        let xmlString = buffer.toString('utf8').trim();

        // Remove trailing null bytes which might be padding from AES-CBC decryption
        while (xmlString.endsWith('\0')) {
            xmlString = xmlString.slice(0, -1);
        }

        if (!xmlString.includes('<plist')) {
            xmlString = `<plist version="1.0">\n${xmlString}\n</plist>`;
        }
        if (!xmlString.includes('<?xml')) {
            xmlString =
                `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n` +
                xmlString;
        }
        return plist.parse(xmlString);
    }
}

/**
 * Generates an encrypted password using PBKDF2 (SHA-256) according to Apple's SRP parameters.
 *
 * @param password - The plaintext password.
 * @param salt - The salt provided by the server.
 * @param iterations - The number of hash iterations.
 * @param srpProtocol - The SRP protocol version (e.g., "s2k" or "s2k_fo").
 * @returns The PBKDF2 derived key buffer.
 */
function encryptPassword(
    password: string,
    salt: Buffer,
    iterations: number,
    srpProtocol: string,
): Buffer {
    let passwordHash = crypto.createHash('sha256').update(password, 'utf8').digest();
    if (srpProtocol === 's2k_fo') {
        passwordHash = Buffer.from(passwordHash.toString('hex'), 'utf8');
    }
    return crypto.pbkdf2Sync(passwordHash, salt, iterations, 32, 'sha256');
}

/**
 * Decrypts the Secure Payload Data (SPD) using AES-256-CBC.
 *
 * @param sessionKey - The SRP session key.
 * @param encryptedData - The encrypted Secure Payload Data buffer.
 * @returns The decrypted Secure Payload Data buffer.
 */
function decryptSecurePayloadData(sessionKey: Uint8Array, encryptedData: Buffer): Buffer {
    const sessionKeyBuffer = Buffer.from(sessionKey);
    const extraDataKey = crypto
        .createHmac('sha256', sessionKeyBuffer)
        .update('extra data key:')
        .digest();
    let extraDataIv = crypto
        .createHmac('sha256', sessionKeyBuffer)
        .update('extra data iv:')
        .digest();
    extraDataIv = extraDataIv.subarray(0, 16);

    const decipher = crypto.createDecipheriv('aes-256-cbc', extraDataKey, extraDataIv);

    let decryptedBuffer = decipher.update(encryptedData);
    decryptedBuffer = Buffer.concat([decryptedBuffer, decipher.final()]);

    // Trim trailing null bytes
    let end = decryptedBuffer.length;
    while (end > 0 && decryptedBuffer[end - 1] === 0) end--;
    return decryptedBuffer.subarray(0, end);
}

/**
 * Represents an Apple ID account, managing authentication, Two-Factor Authentication (2FA),
 * and session state.
 */
export class AppleAccount {
    public state: AppleAccountSessionState;
    private _passwordStore?: string; // Temporarily stores password for 2FA re-authentication

    /**
     * Initializes a new Apple Account.
     *
     * @param anisetteProvider - The provider for Anisette (machine-specific) headers.
     * @param username - The Apple ID (email address).
     */
    constructor(
        public anisetteProvider: RemoteAnisetteProvider,
        username: string = '',
    ) {
        this.state = {
            loginState: LoginState.LOGGED_OUT,
            username,
            tokens: null,
            ids: { uid: crypto.randomUUID(), devid: crypto.randomUUID() },
            sessionData: {},
            accountInfo: {},
        } as any;
    }

    /**
     * Attempts to log into the Apple account.
     *
     * @param password - The Apple ID password.
     * @returns The resulting LoginState (e.g., LOGGED_IN or REQUIRE_2FA).
     */
    async login(password: string): Promise<LoginState> {
        this._passwordStore = password;
        const state = await this._authenticateGrandSlam(this.state.username, password);
        if (state === LoginState.REQUIRE_2FA) {
            return state;
        }
        await this._loginMobileMe();
        return this.state.loginState;
    }

    /**
     * Sends a request to Apple's GrandSlam service.
     *
     * @param parameters - The payload to include in the request.
     * @returns The parsed plist response object.
     * @throws {Error} If the request fails or the response cannot be parsed.
     */
    private async _requestGrandSlam(parameters: any): Promise<any> {
        const anisetteHeaders = await this.anisetteProvider.getHeaders();
        const clientPayloadData = {
            bootstrap: true,
            icscrec: true,
            pbe: false,
            prkgen: true,
            svct: 'iCloud',
            ...anisetteHeaders,
        };

        // Remove undefined properties to prevent plist builder errors
        for (const key in clientPayloadData) {
            if ((clientPayloadData as any)[key] === undefined) {
                delete (clientPayloadData as any)[key];
            }
        }

        const requestBody = {
            Header: { Version: '1.0.1' },
            Request: { cpd: clientPayloadData, ...parameters },
        };

        const requestHeaders = {
            'Content-Type': 'text/x-xml-plist',
            Accept: '*/*',
            'User-Agent': 'akd/1.0 CFNetwork/978.0.7 Darwin/18.7.0',
            'X-MMe-Client-Info': anisetteHeaders['X-Mme-Client-Info'],
        };

        const response = await axios.post(
            'https://gsa.apple.com/grandslam/GsService2',
            plist.build(requestBody),
            {
                headers: requestHeaders,
                responseType: 'arraybuffer',
            },
        );

        const parsedResponse = parseApplePlist(response.data);
        return parsedResponse.Response;
    }

    /**
     * Performs the Secure Remote Password (SRP) authentication flow with Apple.
     *
     * @param username - The Apple ID username.
     * @param password - The Apple ID password.
     * @returns The resulting LoginState.
     */
    private async _authenticateGrandSlam(username: string, password?: string): Promise<LoginState> {
        const passToUse = password || this._passwordStore;
        if (!passToUse) throw new Error('Password required for authentication');
        this.state.username = username;

        const srpInstance = new Srp(Mode.GSA, Hash.SHA256, 2048);
        const srpClient = await srpInstance.newClient(Buffer.from(username), Buffer.from(''));

        const clientPublicKeyBuffer = Buffer.from(SrpUtil.bytesFromBigint(srpClient.A));

        let responsePayload = await this._requestGrandSlam({
            A2k: clientPublicKeyBuffer,
            u: username,
            ps: ['s2k', 's2k_fo'],
            o: 'init',
        });

        if (responsePayload.Status?.ec !== 0) {
            throw new Error(`Email verification failed: ${responsePayload.Status?.em}`);
        }

        const srpProtocol = responsePayload.sp as string;
        if (srpProtocol !== 's2k' && srpProtocol !== 's2k_fo') {
            throw new Error(`Unsupported SRP protocol. Server returned: ${srpProtocol}`);
        }

        const encryptedPassword = encryptPassword(
            passToUse,
            Buffer.from(responsePayload.s),
            responsePayload.i,
            srpProtocol,
        );
        srpClient.p = encryptedPassword;

        const m1Hex = await srpClient.generate(
            Buffer.from(responsePayload.s),
            Buffer.from(responsePayload.B),
        );

        responsePayload = await this._requestGrandSlam({
            c: responsePayload.c,
            M1: Buffer.from(m1Hex, 'hex'),
            u: username,
            o: 'complete',
        });

        if (responsePayload.Status?.ec !== 0) {
            throw new Error(`Password authentication failed: ${responsePayload.Status?.em}`);
        }

        const decryptedSpd = decryptSecurePayloadData(
            srpClient.K,
            Buffer.from(responsePayload.spd),
        );
        const securePayloadData = parseApplePlist(decryptedSpd);

        const authType = responsePayload.Status?.au;
        if (authType === 'secondaryAuth' || authType === 'trustedDeviceSecondaryAuth') {
            (this.state as any).sessionData = {
                adsid: securePayloadData.adsid,
                idms_token: securePayloadData.GsIdmsToken,
            };
            this.state.loginState = LoginState.REQUIRE_2FA;
            return this.state.loginState;
        }

        if (authType === undefined || authType === null) {
            const idms_pet = securePayloadData.t?.['com.apple.gs.idms.pet']?.token || '';
            (this.state as any).sessionData = { adsid: securePayloadData.adsid, idms_pet };
            this.state.loginState = LoginState.AUTHENTICATED;
            return this.state.loginState;
        }

        throw new Error(`Unknown authentication value: ${authType}`);
    }

    /**
     * Completes the login process by fetching the MobileMe delegates and SearchParty tokens.
     */
    private async _loginMobileMe(): Promise<void> {
        const sessionData = (this.state as any).sessionData;
        const requestPayload = plist.build({
            'apple-id': this.state.username,
            delegates: { 'com.apple.mobileme': {} },
            password: sessionData.idms_pet,
            'client-id': (this.state as any).ids.uid,
        });

        const anisetteHeaders = await this.anisetteProvider.getHeaders();
        const headers = {
            'X-Apple-ADSID': sessionData.adsid,
            'User-Agent': 'com.apple.iCloudHelper/282 CFNetwork/1408.0.4 Darwin/22.5.0',
            ...anisetteHeaders,
            'X-Mme-Client-Info':
                '<MacBookPro18,3> <Mac OS X;13.4.1;22F8> <com.apple.AOSKit/282 (com.apple.accountsd/113)>',
            Authorization: `Basic ${Buffer.from(`${this.state.username}:${sessionData.idms_pet}`).toString('base64')}`,
        };

        const response = await axios.post(
            'https://setup.icloud.com/setup/iosbuddy/loginDelegates',
            requestPayload,
            {
                headers,
                responseType: 'arraybuffer',
            },
        );

        const parsedResponse = parseApplePlist(response.data);
        const mobileMeData = parsedResponse.delegates?.['com.apple.mobileme'] || {};
        const status = mobileMeData.status ?? parsedResponse.status;

        if (status !== 0) {
            throw new Error(
                `MobileMe login failed: ${mobileMeData['status-message'] || parsedResponse['status-message']}`,
            );
        }

        this.state.tokens = {
            searchPartyToken: mobileMeData['service-data'].tokens.searchPartyToken,
            dsid: parsedResponse.dsid,
        };
        this.state.loginState = LoginState.LOGGED_IN;
    }

    /**
     * Generic request handler for 2FA-related endpoints.
     *
     * @param method - HTTP method (GET, POST, PUT, etc.).
     * @param url - The Apple API URL.
     * @param data - The optional request body.
     * @param customHeaders - Any additional headers to merge.
     * @returns The raw response string (often HTML or Plist).
     */
    private async _request2FAGeneric(
        method: string,
        url: string,
        data?: any,
        customHeaders?: any,
    ): Promise<string> {
        const sessionData = (this.state as any).sessionData;
        const identityToken = Buffer.from(
            `${sessionData.adsid}:${sessionData.idms_token}`,
        ).toString('base64');

        const anisetteHeaders = await this.anisetteProvider.getHeaders();
        const headers = {
            'User-Agent': 'Xcode',
            'Accept-Language': 'en-us',
            'X-Apple-Identity-Token': identityToken,
            ...anisetteHeaders,
            ...customHeaders,
        };

        try {
            const response = await axios({ method, url, data, headers });
            return response.data;
        } catch (error: any) {
            if (error.response?.data?.serviceErrors?.length > 0) {
                const svcError = error.response.data.serviceErrors[0];
                throw new Error(`${svcError.title}: ${svcError.message}`, { cause: error });
            }
            throw error;
        }
    }

    /**
     * Fetches the list of trusted phone numbers available for SMS 2FA.
     *
     * @returns An array of trusted phone numbers.
     */
    async getTrustedPhoneNumbers(): Promise<
        Array<{ id: number; numberWithDialCode: string; pushMode: string }>
    > {
        const html = await this._request2FAGeneric('GET', 'https://gsa.apple.com/auth');

        let bootArgs: any;
        if (typeof html === 'object') {
            bootArgs = html;
        } else {
            // Extract boot_args JSON from the HTML using regex
            const bootArgsMatch = html.match(/"boot_args".*?>({.*?})<\/script>/is);
            if (!bootArgsMatch || !bootArgsMatch[1]) {
                throw new Error("Could not extract phone numbers from Apple's auth page.");
            }
            try {
                bootArgs = JSON.parse(bootArgsMatch[1]);
            } catch (e) {
                throw new Error('Failed to parse boot_args JSON.', { cause: e });
            }
        }

        const phoneNumbers = 
            bootArgs?.direct?.phoneNumberVerification?.trustedPhoneNumbers || 
            bootArgs?.trustedPhoneNumbers ||
            bootArgs?.stepVerification?.trustedPhoneNumbers || 
            [];

        return phoneNumbers;
    }

    /**
     * Requests Apple to send an SMS 2FA code to a specific phone number.
     *
     * @param phoneNumberId - The ID of the target phone number.
     */
    async requestSms2FA(phoneNumberId: number): Promise<void> {
        await this._request2FAGeneric('PUT', 'https://gsa.apple.com/auth/verify/phone', {
            phoneNumber: { id: phoneNumberId },
            mode: 'sms',
        });
    }

    /**
     * Submits the 6-digit SMS 2FA code back to Apple to complete authentication.
     *
     * @param phoneNumberId - The ID of the phone number the code was sent to.
     * @param code - The 6-digit verification code.
     * @returns The resulting LoginState.
     */
    async submitSms2FA(phoneNumberId: number, code: string): Promise<LoginState> {
        await this._request2FAGeneric(
            'POST',
            'https://gsa.apple.com/auth/verify/phone/securitycode',
            { phoneNumber: { id: phoneNumberId }, securityCode: { code }, mode: 'sms' },
        );
        const state = await this._authenticateGrandSlam(this.state.username);
        if (state === LoginState.AUTHENTICATED) {
            await this._loginMobileMe();
        }
        return this.state.loginState;
    }

    /**
     * Pushes a 2FA prompt to all active Trusted Devices associated with this Apple ID.
     */
    async requestTrustedDevice2FA(): Promise<void> {
        await this._request2FAGeneric(
            'GET',
            'https://gsa.apple.com/auth/verify/trusteddevice',
            undefined,
            {
                'Content-Type': 'text/x-xml-plist',
                Accept: 'text/x-xml-plist',
            },
        );
    }

    /**
     * Submits the 6-digit code retrieved from a Trusted Device back to Apple.
     *
     * @param code - The 6-digit verification code.
     * @returns The resulting LoginState.
     */
    async submitTrustedDevice2FA(code: string): Promise<LoginState> {
        await this._request2FAGeneric(
            'GET',
            'https://gsa.apple.com/grandslam/GsService2/validate',
            undefined,
            {
                'security-code': code,
                'Content-Type': 'text/x-xml-plist',
                Accept: 'text/x-xml-plist',
            },
        );
        const state = await this._authenticateGrandSlam(this.state.username);
        if (state === LoginState.AUTHENTICATED) {
            await this._loginMobileMe();
        }
        return this.state.loginState;
    }

    /**
     * Saves the current account session to a local JSON file.
     *
     * @param directory - The directory path to save the session file into.
     */
    saveSession(directory: string): void {
        if (!fs.existsSync(directory)) {
            fs.mkdirSync(directory, { recursive: true });
        }
        const filepath = path.join(directory, `${this.state.username}.json`);
        const data = JSON.stringify(this.state, null, 2);
        fs.writeFileSync(filepath, data, 'utf-8');
    }

    /**
     * Loads a previously saved Apple Account session.
     *
     * @param directory - The directory containing session files.
     * @param username - The Apple ID associated with the session.
     * @param anisetteProvider - The Anisette provider to use with this session.
     * @returns A restored AppleAccount instance, or null if no session was found.
     */
    static loadSession(
        directory: string,
        username: string,
        anisetteProvider: RemoteAnisetteProvider,
    ): AppleAccount | null {
        const filepath = path.join(directory, `${username}.json`);
        if (!fs.existsSync(filepath)) {
            return null;
        }
        const data = fs.readFileSync(filepath, 'utf-8');
        const state: AppleAccountSessionState = JSON.parse(data);
        const account = new AppleAccount(anisetteProvider, state.username);
        account.state = state;
        return account;
    }
}
