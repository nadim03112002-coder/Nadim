import { auth, ensureFirebaseAuthSession } from "../firebase";

interface CachedToken {
  token: string;
  expMs: number;
}

// Held strictly in JS memory (never localStorage or sessionStorage)
let inMemoryAppSessionToken: CachedToken | null = null;
let inMemoryUploadToken: CachedToken | null = null;
let uploadSessionPromise: Promise<string | null> | null = null;

function decodeTokenExpMs(token: string): number {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return Date.now() + 5 * 60 * 1000;
    const rawPayload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = rawPayload + "===".slice((rawPayload.length + 3) % 4);
    const parsed = JSON.parse(atob(padded));
    if (typeof parsed?.exp === "number" && Number.isFinite(parsed.exp)) {
      return parsed.exp * 1000;
    }
  } catch {}
  return Date.now() + 5 * 60 * 1000;
}

function isTokenUsable(cached: CachedToken | null): boolean {
  return Boolean(cached && cached.token && cached.expMs - Date.now() > 60_000);
}

export function setAppSessionToken(token?: string | null): void {
  const clean = String(token || "").trim();
  if (!clean) {
    inMemoryAppSessionToken = null;
    return;
  }
  inMemoryAppSessionToken = {
    token: clean,
    expMs: decodeTokenExpMs(clean),
  };
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("nst-auth-session-ready"));
    } catch {}
  }
}

export function hasValidAppSessionToken(): boolean {
  return isTokenUsable(inMemoryAppSessionToken);
}

const authLogoutCleanups = new Set<() => void>();

export function registerAuthLogoutCleanup(cb: () => void): () => void {
  authLogoutCleanups.add(cb);
  return () => {
    authLogoutCleanups.delete(cb);
  };
}

export function clearAuthSessionTokens(): void {
  inMemoryAppSessionToken = null;
  inMemoryUploadToken = null;
  authLogoutCleanups.forEach((cb) => {
    try {
      cb();
    } catch {}
  });
}

export async function fetchAnonymousUploadSessionToken(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && isTokenUsable(inMemoryUploadToken)) {
    return inMemoryUploadToken!.token;
  }
  if (forceRefresh) {
    inMemoryUploadToken = null;
  }
  if (uploadSessionPromise && !forceRefresh) {
    return uploadSessionPromise;
  }

  const run = async (): Promise<string | null> => {
    try {
      let schoolId = "";
      try {
        schoolId = String(localStorage.getItem("nst_active_school_id") || "").trim();
      } catch {}
      const res = await fetch("/api/auth/upload-session", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(schoolId ? { schoolId } : {}),
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      const tok = String(data?.token || "").trim();
      if (!tok) return null;
      inMemoryUploadToken = {
        token: tok,
        expMs: decodeTokenExpMs(tok),
      };
      return tok;
    } catch {
      return null;
    } finally {
      if (uploadSessionPromise === activePromise) {
        uploadSessionPromise = null;
      }
    }
  };

  const activePromise = run();
  if (!forceRefresh) {
    uploadSessionPromise = activePromise;
  }
  return activePromise;
}

export async function getFirebaseIdToken(options?: {
  allowAnonymous?: boolean;
  forceRefresh?: boolean;
}): Promise<string | null> {
  const forceRefresh = Boolean(options?.forceRefresh);
  try {
    if (auth && !auth.currentUser && typeof (auth as any).authStateReady === "function") {
      await Promise.race([
        (auth as any).authStateReady().catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    }
    const currentUser = auth?.currentUser || null;
    const isAnonUser = Boolean(currentUser?.isAnonymous);

    // 1. Always prefer a genuine non-anonymous Firebase ID token
    if (currentUser && !isAnonUser) {
      const fbToken = await currentUser.getIdToken(forceRefresh).catch(() => null);
      if (fbToken) return fbToken;
    }

    // 2. Prefer verified in-memory portal session token (nsts1.) over anonymous Firebase auth
    if (isTokenUsable(inMemoryAppSessionToken) && (!forceRefresh || isAnonUser || !currentUser)) {
      return inMemoryAppSessionToken!.token;
    }

    // 3. Only use anonymous Firebase ID token when caller explicitly permits anonymous sessions
    if (currentUser && isAnonUser && options?.allowAnonymous !== false) {
      const fbToken = await currentUser.getIdToken(forceRefresh).catch(() => null);
      if (fbToken) return fbToken;
    }

    if (options?.allowAnonymous) {
      if (!forceRefresh) {
        const anonUser = await ensureFirebaseAuthSession().catch(() => null);
        if (anonUser) {
          const anonToken = await anonUser.getIdToken(false).catch(() => null);
          if (anonToken) return anonToken;
        }
      }
      return await fetchAnonymousUploadSessionToken(forceRefresh);
    }

    return null;
  } catch {
    if (isTokenUsable(inMemoryAppSessionToken)) {
      return inMemoryAppSessionToken!.token;
    }
    if (options?.allowAnonymous) {
      return await fetchAnonymousUploadSessionToken(forceRefresh).catch(() => null);
    }
    return null;
  }
}

export async function getFirebaseAuthHeaders(
  baseHeaders: Record<string, string> = {},
  options?: { allowAnonymous?: boolean; forceRefresh?: boolean }
): Promise<Record<string, string>> {
  const token = await getFirebaseIdToken(options);
  if (!token) return { ...baseHeaders };
  return {
    ...baseHeaders,
    Authorization: `Bearer ${token}`,
  };
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options?: { allowAnonymous?: boolean; forceRefresh?: boolean }
): Promise<Response> {
  const token = await getFirebaseIdToken(options);
  const headers = new Headers(init.headers || {});
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(input, { ...init, headers });
  if (res.status === 401 && !options?.forceRefresh && !(init.body instanceof ReadableStream)) {
    if (token && inMemoryAppSessionToken?.token === token) {
      inMemoryAppSessionToken = null;
    }
    if (token && inMemoryUploadToken?.token === token) {
      inMemoryUploadToken = null;
    }
    let refreshedToken = await getFirebaseIdToken({
      allowAnonymous: options?.allowAnonymous,
      forceRefresh: true,
    });
    if ((!refreshedToken || refreshedToken === token) && options?.allowAnonymous) {
      refreshedToken = await fetchAnonymousUploadSessionToken(true);
    }
    if (refreshedToken && refreshedToken !== token) {
      const retryHeaders = new Headers(init.headers || {});
      retryHeaders.set("Authorization", `Bearer ${refreshedToken}`);
      return fetch(input, { ...init, headers: retryHeaders });
    }
  }
  return res;
}
