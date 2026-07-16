export interface LocationReport {
    timestamp: number;
    endAt?: number;
    latitude: number;
    longitude: number;
    accuracy: number;
    battery: number | string;
}

export interface Device {
    id: string;
    code?: string;
    name: string;
    battery: number | string;
    lastSeen: number;
    icon: string;
    latitude?: number;
    longitude?: number;
    color?: string;
}
