import { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'FINDMY Tracker',
        short_name: 'FINDMY',
        description: 'Hệ thống theo dõi thiết bị GPS thời gian thực.',
        start_url: '/',
        display: 'standalone',
        background_color: '#000000',
        theme_color: '#06b6d4',
        icons: [
            {
                src: '/icon.svg',
                sizes: 'any',
                type: 'image/svg+xml',
            },
        ],
    };
}
