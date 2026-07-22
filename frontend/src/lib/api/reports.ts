import client from './client';

export async function triggerReSync(deviceId: string): Promise<void> {
    await client.post('/reports/re-sync', { deviceId });
}
