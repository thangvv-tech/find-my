import axios from 'axios';

/**
 * Defines the structure of Anisette headers required by Apple's authentication services.
 * Anisette headers contain machine-specific identity data that Apple uses to verify the client's hardware.
 */
export interface AnisetteHeaders {
    'X-Apple-I-MD': string;
    'X-Apple-I-MD-M': string;
    'X-Apple-I-MD-RINFO': string;
    'X-Apple-I-MD-LU': string;
    'X-Apple-I-SRL-NO': string;
    'X-Mme-Client-Info': string;
    'X-Apple-I-Client-Time': string;
    'X-Apple-I-TimeZone': string;
    'X-Apple-Locale': string;
    'X-Mme-Device-Id': string;
    loc: string;
}

/**
 * A provider that fetches Anisette data from a remote server.
 * This is useful for environments that cannot generate Anisette data natively (e.g., non-macOS platforms).
 */
export class RemoteAnisetteProvider {
    /**
     * Initializes the RemoteAnisetteProvider.
     *
     * @param serverUrl - The base URL of the remote Anisette server (e.g., http://127.0.0.1:6969).
     */
    constructor(private serverUrl: string) {
        if (!this.serverUrl.endsWith('/')) {
            this.serverUrl += '/';
        }
    }

    /**
     * Retrieves the Anisette headers from the remote server.
     *
     * @returns A promise resolving to the Anisette headers dictionary.
     * @throws {Error} If the server request fails.
     */
    async getHeaders(): Promise<AnisetteHeaders> {
        try {
            const response = await axios.get(this.serverUrl);
            const data = response.data;

            return {
                'X-Apple-I-MD': data['X-Apple-I-MD'],
                'X-Apple-I-MD-M': data['X-Apple-I-MD-M'],
                'X-Apple-I-MD-RINFO': data['X-Apple-I-MD-RINFO'] || '17106176',
                'X-Apple-I-MD-LU': data['X-Apple-I-MD-LU'],
                'X-Apple-I-SRL-NO': data['X-Apple-I-SRL-NO'],
                'X-Mme-Client-Info': data['X-Mme-Client-Info'] || data['X-MMe-Client-Info'],
                'X-Apple-I-Client-Time': data['X-Apple-I-Client-Time'],
                'X-Apple-I-TimeZone': data['X-Apple-I-TimeZone'],
                'X-Apple-Locale': data['X-Apple-Locale'],
                'X-Mme-Device-Id': data['X-Mme-Device-Id'],
                loc: data['loc'] || data['X-Apple-Locale'],
            };
        } catch (error) {
            throw new Error(
                `Failed to fetch anisette data from remote provider at ${this.serverUrl}: ${error}`,
                { cause: error },
            );
        }
    }
}
