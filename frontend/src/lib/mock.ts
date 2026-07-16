export function pseudoRandom(seed: number) {
    const x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
}

export function getDeviceSeed(id: string) {
    return Array.from(id).reduce((acc, char) => acc + char.charCodeAt(0), 0);
}

export function getMockDeviceBaseLocation(id: string) {
    if (id === 'dev-001') return { lat: 40.7128, lng: -74.0060 }; // New York
    if (id === 'dev-002') return { lat: 48.8566, lng: 2.3522 }; // Paris
    if (id === 'dev-003') return { lat: 35.6762, lng: 139.6503 }; // Tokyo

    const seed = getDeviceSeed(id);
    return {
        lat: (pseudoRandom(seed + 1) - 0.5) * 120, // -60 to 60
        lng: (pseudoRandom(seed + 2) - 0.5) * 360, // -180 to 180
    };
}
