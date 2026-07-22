import type { Metadata } from 'next';
import { Outfit, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const outfit = Outfit({ subsets: ['latin'], variable: '--font-sans' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
    title: 'FINDMY | Real-time GPS Tracker',
    description:
        'Real-time GPS tracking platform. Intuitive interface, precise positioning, and seamless route management.',
    openGraph: {
        title: 'FINDMY | Real-time GPS Tracker',
        description: 'Real-time GPS tracking platform.',
        url: 'https://findmy.thangvv.id.vn',
        siteName: 'FINDMY',
        locale: 'en_US',
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'FINDMY | Real-time GPS Tracker',
        description: 'Real-time GPS tracking platform.',
    },
};

import { ThemeProvider } from '@/components/ThemeProvider';
import SessionProviderWrapper from '@/components/SessionProviderWrapper';

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html
            lang="en"
            className={`${outfit.variable} ${jetbrainsMono.variable}`}
            suppressHydrationWarning
        >
            <body className={`${outfit.className} antialiased`}>
                <SessionProviderWrapper>
                    <ThemeProvider
                        attribute="class"
                        defaultTheme="light"
                        enableSystem
                        disableTransitionOnChange
                    >
                        {children}
                    </ThemeProvider>
                </SessionProviderWrapper>
            </body>
        </html>
    );
}
