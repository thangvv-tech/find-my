import 'next-auth';
import '@auth/core/jwt';

declare module 'next-auth' {
    interface Session {
        backendToken: string;
    }
}

declare module '@auth/core/jwt' {
    interface JWT {
        backendToken?: string;
    }
}
