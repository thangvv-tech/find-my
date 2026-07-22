import axios from 'axios';
import { getSession } from 'next-auth/react';

const client = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000',
});

client.interceptors.request.use(async (config) => {
    const session = await getSession();
    if (session?.backendToken) {
        config.headers['Authorization'] = `Bearer ${session.backendToken}`;
    }
    return config;
});

client.interceptors.response.use(
    (res) => res,
    (err) => {
        if (typeof window !== 'undefined' && err?.response?.status === 401) {
            window.location.href = '/login';
        }
        return Promise.reject(err);
    },
);

export default client;
