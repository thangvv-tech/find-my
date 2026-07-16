import type { Metadata } from 'next';
import { Outfit } from 'next/font/google';
import './globals.css';

const outfit = Outfit({ subsets: ['latin'] });

export const metadata: Metadata = {
    title: 'FindMy Tracker',
    description: 'Modern FindMy web interface',
    openGraph: {
        title: 'FindMy Tracker',
        description: 'Modern FindMy web interface',
        url: 'https://findmy.thangvv.id.vn',
        siteName: 'FindMy Tracker',
        locale: 'en_US',
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'FindMy Tracker',
        description: 'Modern FindMy web interface',
    },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en" className="dark">
            <body className={`${outfit.className} bg-zinc-950 text-zinc-50 antialiased`}>
                {children}
            </body>
        </html>
    );
}
