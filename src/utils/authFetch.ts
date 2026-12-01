import { auth, ensureFirebaseAuthSession } from "../firebase";

export async function getFirebaseIdToken(options?: {
  allowAnonymous?: boolean;
  forceRefresh?: boolean;
}): Promise<string | null> {
  try {
    if (auth && !auth.currentUser && typeof (auth as any).authStateReady === "function") {
      await Promise.race([
        (auth as any).authStateReady().catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    }
    let currentUser = auth?.currentUser || null;
    if (!currentUser && options?.allowAnonymous) {
      currentUser = await ensureFirebaseAuthSession().catch(() => null);
    }
    if (!currentUser) return null;
    return await currentUser.getIdToken(Boolean(options?.forceRefresh));
  } catch {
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
  if (res.status === 401 && auth?.currentUser && !options?.forceRefresh && !(init.body instanceof ReadableStream)) {
    const refreshedToken = await getFirebaseIdToken({ allowAnonymous: options?.allowAnonymous, forceRefresh: true });
    if (refreshedToken && refreshedToken !== token) {
      const retryHeaders = new Headers(init.headers || {});
      retryHeaders.set("Authorization", `Bearer ${refreshedToken}`);
      return fetch(input, { ...init, headers: retryHeaders });
    }
  }
  return res;
}
