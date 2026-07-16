import axios from 'axios';
import { AppleAccount } from '../account/apple-account';
import { KeyPair } from '../crypto/keys';
import { LocationReport } from './location-report';

/**
 * Service to fetch encrypted location reports from Apple's Find My servers.
 */
export class ReportsFetcher {
    /**
     * Initializes the ReportsFetcher with an authenticated Apple Account.
     *
     * @param account - An instance of AppleAccount that has been successfully logged in.
     */
    constructor(private account: AppleAccount) {}

    /**
     * Fetches and decrypts location reports for the specified list of KeyPairs.
     *
     * @param keys - An array of KeyPairs corresponding to the devices to locate.
     * @param startDateMs - The UNIX timestamp in milliseconds specifying the start of the fetch window.
     * @param endDateMs - The UNIX timestamp in milliseconds specifying the end of the fetch window.
     * @returns A promise resolving to an array of decrypted LocationReports.
     * @throws {Error} If the account is not authenticated or the API request fails.
     */
    async fetchReports(
        keys: KeyPair[],
        startDateMs: number,
        endDateMs: number,
    ): Promise<LocationReport[]> {
        if (!this.account.state.tokens) {
            throw new Error('Account not logged in. Missing authentication tokens.');
        }

        const dsid = this.account.state.tokens.dsid;
        const searchPartyToken = this.account.state.tokens.searchPartyToken;
        const authHeader = Buffer.from(`${dsid}:${searchPartyToken}`).toString('base64');
        const anisetteHeaders = await this.account.anisetteProvider.getHeaders();

        // Apple's API silently truncates responses (often to just 8 items) when multiple keys
        // are passed in a single 'ids' array. By creating a separate search object for each key,
        // we bypass this limit and get all reports in a single, fast HTTP request.
        const chunkLimit = 290;
        const decryptedReports: LocationReport[] = [];

        for (let i = 0; i < keys.length; i += chunkLimit) {
            const batchKeys = keys.slice(i, i + chunkLimit);

            const searches = batchKeys.map((k) => ({
                startDate: startDateMs,
                endDate: endDateMs,
                ids: [k.hashedAdvKeyB64],
            }));

            const requestPayload = {
                search: searches,
            };

            const fetchUrl = 'https://gateway.icloud.com/acsnservice/fetch';

            const response = await axios.post(fetchUrl, requestPayload, {
                headers: {
                    Authorization: `Basic ${authHeader}`,
                    'Content-Type': 'application/json',
                    ...anisetteHeaders,
                },
            });

            const content = response.data;
            const results = content.results;
            if (!results) {
                continue;
            }

            for (const result of results) {
                const b64Payload = result.payload;
                if (!b64Payload) continue;

                const matchingKey = batchKeys.find((k) => k.hashedAdvKeyB64 === result.id);
                if (matchingKey) {
                    try {
                        const report = LocationReport.decrypt(b64Payload, matchingKey);
                        if (report.timestamp === 0 && result.datePublished) {
                            (report as any).timestamp = result.datePublished;
                        }
                        decryptedReports.push(report);
                    } catch {
                        // Suppress decryption errors for individual malformed reports
                    }
                }
            }
        }

        return decryptedReports;
    }
}
