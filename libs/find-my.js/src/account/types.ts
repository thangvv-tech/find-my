/**
 * Represents the current authentication state of an Apple Account.
 */
export enum LoginState {
    /** The account is completely logged out. */
    LOGGED_OUT = 0,
    /** The account requires a Two-Factor Authentication (2FA) code to proceed. */
    REQUIRE_2FA = 1,
    /** The account has passed SRP authentication but MobileMe login is pending. */
    AUTHENTICATED = 2,
    /** The account is fully authenticated and tokens are available. */
    LOGGED_IN = 3,
}

/**
 * Stores the authentication tokens obtained after a successful login.
 */
export interface AuthTokens {
    /** The token used to interact with the Search Party (Find My) API. */
    searchPartyToken: string;
    /** The Directory Service ID (DSID) of the Apple Account. */
    dsid: string;
    /** Allow for future token extensions. */
    [key: string]: any;
}

/**
 * Represents the persistable state of an Apple Account session.
 */
export interface AppleAccountSessionState {
    /** The current state of the login flow. */
    loginState: LoginState;
    /** The Apple ID (email) of the account. */
    username: string;
    /** Authentication tokens (null if not fully logged in). */
    tokens: AuthTokens | null;
    /** Randomly generated device IDs for this session. */
    ids: {
        uid: string;
        devid: string;
    };
    /** Internal session variables, like IDMS tokens and ADSID. */
    sessionData: Record<string, any>;
    /** Additional account information. */
    accountInfo: Record<string, any>;
}
