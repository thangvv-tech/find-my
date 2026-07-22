import client from './client';
import { Device } from '@/types';

export interface ListDevicesParams {
    cursor?: string;
    limit?: number;
    q?: string;
    icon?: string;
    battery?: string;
}

export interface ListDevicesResponse {
    data: Device[];
    nextCursor: string | null;
}

export async function listDevices(
    params: ListDevicesParams,
    signal?: AbortSignal,
): Promise<ListDevicesResponse> {
    const res = await client.get('/devices', { params, signal });
    return res.data;
}

export async function createDevice(body: Partial<Device>): Promise<Device> {
    const res = await client.post('/devices', body);
    return res.data;
}

export async function updateDevice(id: string, body: Partial<Device>): Promise<Device> {
    const res = await client.patch(`/devices/${id}`, body);
    return res.data;
}

export async function deleteDevice(id: string): Promise<void> {
    await client.delete(`/devices/${id}`);
}
