import { auth } from '@/auth';
import { NavBar } from './landing/NavBar';
import { HeroSection } from './landing/HeroSection';
import { BroadcastSection } from './landing/BroadcastSection';
import { NetworkSection } from './landing/NetworkSection';
import { DecryptSection } from './landing/DecryptSection';
import { MapSection } from './landing/MapSection';
import { CtaSection } from './landing/CtaSection';

export default async function LandingPage() {
    const session = await auth();
    const hasSession = !!session;

    return (
        <>
            <NavBar hasSession={hasSession} />
            <main>
                <HeroSection hasSession={hasSession} />
                <BroadcastSection />
                <NetworkSection />
                <DecryptSection />
                <MapSection />
                <CtaSection />
            </main>
        </>
    );
}
