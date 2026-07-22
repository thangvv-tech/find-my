import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import GitHub from 'next-auth/providers/github';
import { postOAuthLogin } from '@/lib/api/auth';

const providers = [
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
        ? [
              Google({
                  clientId: process.env.GOOGLE_CLIENT_ID,
                  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
              }),
          ]
        : []),
    ...(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
        ? [
              GitHub({
                  clientId: process.env.GITHUB_CLIENT_ID,
                  clientSecret: process.env.GITHUB_CLIENT_SECRET,
              }),
          ]
        : []),
];

export function getProviderMap() {
    return [
        ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
            ? [{ id: 'google', name: 'Google' }]
            : []),
        ...(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
            ? [{ id: 'github', name: 'GitHub' }]
            : []),
    ];
}

export const { handlers, auth, signIn, signOut } = NextAuth({
    trustHost: true,
    providers,
    callbacks: {
        async signIn({ user, account, profile }) {
            if (!account || !profile || !user.email) return false;
            try {
                const data = await postOAuthLogin({
                    provider: account.provider,
                    providerId: account.providerAccountId,
                    email: user.email,
                    emailVerified:
                        account.provider === 'google'
                            ? !!(profile as { email_verified?: boolean }).email_verified
                            : account.provider === 'github',
                    name: user.name,
                    picture: user.image,
                });
                // Stash token on user object so jwt callback can pick it up
                (user as { backendToken?: string }).backendToken = data.access_token;
                return true;
            } catch (err) {
                console.error('[auth] postOAuthLogin failed:', err);
                return false;
            }
        },
        async jwt({ token, user }) {
            if (user && (user as { backendToken?: string }).backendToken) {
                token.backendToken = (user as { backendToken?: string }).backendToken;
            }
            return token;
        },
        async session({ session, token }) {
            session.backendToken = token.backendToken as string;
            return session;
        },
    },
    pages: {
        signIn: '/login',
    },
});
