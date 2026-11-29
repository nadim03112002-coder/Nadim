import { auth, ensureFirebaseAuthSession } from "../firebase";

export async function getFirebaseIdToken(options?: {
  allowAnonymous?: boolean;
}): Promise<string | null> {
  try {
    let currentUser = auth?.currentUser || null;
    if (!currentUser && options?.allowAnonymous) {
      currentUser = await ensureFirebaseAuthSession().catch(() => null);
    }
    if (!currentUser) return null;
    return await currentUser.getIdToken();
  } catch {
    return null;
  }
}

export async function getFirebaseAuthHeaders(
  baseHeaders: Record<string, string> = {},
  options?: { allowAnonymous?: boolean }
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
  options?: { allowAnonymous?: boolean }
): Promise<Response> {
  const token = await getFirebaseIdToken(options);
  const headers = new Headers(init.headers || {});
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
}
