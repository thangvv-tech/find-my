export const dynamic = 'force-dynamic';

import { Logo } from '@/components/Logo';
import { PwaInstallButton } from '@/components/PwaInstallButton';
import { ThemeToggle } from '@/components/ThemeToggle';
import { getProviderMap } from '@/auth';
import { LoginButtons } from './LoginButtons';

export default function LoginPage() {
    const providers = getProviderMap();

    return (
        <div className="relative min-h-screen w-full bg-paper flex items-center justify-center p-6 overflow-hidden">
            {/* Background texture */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,var(--color-rule)_1px,transparent_1px)] [background-size:24px_24px] opacity-40"></div>
            
            <div className="absolute top-6 right-6 flex items-center gap-3 z-10">
                <ThemeToggle />
                <PwaInstallButton />
            </div>

            <div className="relative z-10 w-full max-w-sm p-8 rounded-2xl border border-rule bg-paper/70 backdrop-blur-xl shadow-2xl shadow-ink/5">
                <div className="flex flex-col items-center gap-6 mb-8 text-center">
                    <div className="mb-2">
                        <Logo />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <h1 className="text-2xl font-medium tracking-tight text-ink">Welcome back</h1>
                        <p className="text-sm text-ink-2">Sign in to your account</p>
                    </div>
                </div>
                
                <div className="flex flex-col gap-3 w-full">
                    <LoginButtons providers={providers} />
                </div>
            </div>
        </div>
    );
}
