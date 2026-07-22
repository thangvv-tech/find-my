import client from './client';

export async function downloadKeyfile(deviceId: string, code: string): Promise<void> {
    const res = await client.get(`/devices/${deviceId}/keyfile`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${code}.keyfile`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}
