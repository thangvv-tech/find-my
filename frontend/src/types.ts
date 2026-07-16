export interface LocationReport {
    timestamp: number;
    endAt?: number;
    latitude: number;
    longitude: number;
    accuracy: number;
    battery: 'full' | 'medium' | 'low' | 'critical';
}

export interface Device {
    id: string;
    code?: string;
    name: string;
    battery: 'full' | 'medium' | 'low' | 'critical';
    lastSeen: number;
    icon: string;
    latitude?: number;
    longitude?: number;
    color?: string;
}
