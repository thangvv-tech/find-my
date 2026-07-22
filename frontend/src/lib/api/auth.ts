import axios from 'axios';

const baseURL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
const internalSecret = process.env.BACKEND_INTERNAL_SECRET || '';

export async function postOAuthLogin(profile: {
    provider: string;
    providerId: string;
    email: string;
    emailVerified: boolean;
    name?: string | null;
    picture?: string | null;
}): Promise<{ access_token: string }> {
    const res = await axios.post(`${baseURL}/auth/oauth`, profile, {
        headers: { 'x-internal-secret': internalSecret },
    });
    return res.data;
}
