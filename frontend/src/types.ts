export interface LocationReport {
    id: string;
    lat: number;
    lon: number;
    acc: number;
    batteryStatus: 'full' | 'medium' | 'low' | 'critical' | null;
    startAt: string;
    endAt: string;
}

export interface Device {
    id: string;
    code?: string;
    name: string;
    batteryStatus: 'full' | 'medium' | 'low' | 'critical' | null;
    latestReportAt: string | null;
    icon: string;
    latestLat?: number | null;
    latestLon?: number | null;
    latestAcc?: number | null;
    color?: string;
    privateKeys?: string[];
}
