import client from './client';
import { LocationReport } from '@/types';

export async function listLocations(deviceId: string): Promise<LocationReport[]> {
    const res = await client.get(`/devices/${deviceId}/locations`);
    const list = res.data.data ?? res.data;
    return list;
}
