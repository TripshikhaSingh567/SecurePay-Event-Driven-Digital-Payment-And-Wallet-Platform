import {
  UserManager,
  WebStorageStateStore,
  InMemoryWebStorage,
  User,
} from 'oidc-client-ts';

const ISSUER_URL = import.meta.env.VITE_KEYCLOAK_ISSUER || 'http://localhost:8080/realms/securepay';
const CLIENT_ID = 'securepay-web';
const REDIRECT_URI = `${window.location.origin}/auth/callback`;
const POST_LOGOUT_REDIRECT_URI = `${window.location.origin}/`;

/**
 * Keycloak OIDC UserManager configured for:
 * - Authorization Code Flow + PKCE S256
 * - Strictly IN-MEMORY storage for tokens (Never in localStorage or sessionStorage)
 * - SessionStorage ONLY for short-lived PKCE state parameter
 */
export const userManager = new UserManager({
  authority: ISSUER_URL,
  client_id: CLIENT_ID,
  redirect_uri: REDIRECT_URI,
  post_logout_redirect_uri: POST_LOGOUT_REDIRECT_URI,
  response_type: 'code',
  scope: 'openid profile email',
  userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
  stateStore: new WebStorageStateStore({ store: window.sessionStorage }),
  loadUserInfo: true,
});

export const RETURN_URL_KEY = 'securepay_return_url';

export function saveReturnUrl(url: string) {
  try {
    sessionStorage.setItem(RETURN_URL_KEY, url);
  } catch {
    // SessionStorage may fail in private mode; silently ignore
  }
}

export function popReturnUrl(): string | null {
  try {
    const url = sessionStorage.getItem(RETURN_URL_KEY);
    if (url) {
      sessionStorage.removeItem(RETURN_URL_KEY);
    }
    return url;
  } catch {
    return null;
  }
}

export async function loginRedirect(returnUrl?: string): Promise<void> {
  if (returnUrl) {
    saveReturnUrl(returnUrl);
  }
  await userManager.signinRedirect();
}

export async function logoutRedirect(): Promise<void> {
  try {
    sessionStorage.removeItem(RETURN_URL_KEY);
  } catch {
    // ignore
  }
  await userManager.signoutRedirect();
}

export async function handleCallback(): Promise<User> {
  const user = await userManager.signinCallback();
  if (!user) {
    throw new Error('No user profile returned from authentication provider');
  }
  return user;
}


/**
 * Directly obtain the current valid access token from UserManager.
 * Reads directly from in-memory user store without relying on React state.
 */
export async function getAccessToken(): Promise<string | null> {
  try {
    const user = await userManager.getUser();
    if (user && !user.expired && user.access_token) {
      return user.access_token;
    }
    return null;
  } catch {
    return null;
  }
}
