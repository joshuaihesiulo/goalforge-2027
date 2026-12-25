import "server-only";
import { createVerify, sign as cryptoSign } from "node:crypto";

/**
 * Zero-dependency Firebase Admin REST client (Auth + Firestore).
 * Uses only fetch + node:crypto, avoiding firebase-admin's jose/jwks-rsa ESM
 * conflict in Vercel's Node 26 serverless runtime.
 */

export const FIREBASE_SESSION_COOKIE = "gf_fb_session";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const FIRESTORE_BASE = "https://firestore.googleapis.com/v1";
const IDTK_BASE = "https://identitytoolkit.googleapis.com/v1";
const CERT_URL = "https://www.googleapis.com/identitytoolkit/v3/relyingparty/publicKeys";

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function projectId(): string {
  return env("FIREBASE_PROJECT_ID");
}

function apiKey(): string {
  return env("FIREBASE_API_KEY");
}

function privateKey(): string {
  const raw = env("FIREBASE_PRIVATE_KEY");
  if (!raw) return "";
  // Support real newlines, JSON-escaped \n, and double-escaped \\n.
  return raw.replace(/\\\\n/g, "\n").replace(/\\n/g, "\n");
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

async function readJson(response: Response, label: string): Promise<Record<string, unknown>> {
  const text = await response.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`${label} HTTP ${response.status}: ${text.slice(0, 180)}`);
  }
}

export interface DecodedFirebaseSession {
  uid: string;
  email: string;
  name: string;
}

let cachedToken: { token: string; expires: number } | null = null;

export async function getGoogleAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.token;
  const clientEmail = env("FIREBASE_CLIENT_EMAIL");
  const key = privateKey();
  if (!clientEmail || !key || !projectId()) throw new Error("FIREBASE_NOT_CONFIGURED");

  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: clientEmail,
      scope:
        "https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email",
      aud: GOOGLE_TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  );
  const signingInput = `${header}.${claim}`;
  const signature = cryptoSign("RSA-SHA256", Buffer.from(signingInput), key).toString("base64url");

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${signingInput}.${signature}`,
    }),
  });
  const data = (await readJson(response, "GOOGLE_TOKEN")) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!response.ok || !data.access_token) {
    throw new Error(`FIREBASE_TOKEN_ERROR: ${data.error_description ?? response.status}`);
  }
  cachedToken = {
    token: data.access_token,
    expires: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return cachedToken.token;
}

export async function firebaseRestAuth(
  action: string,
  body: Record<string, unknown>,
): Promise<{ idToken?: string; localId?: string; email?: string; error?: { message?: string } }> {
  const response = await fetch(`${IDTK_BASE}/accounts:${action}?key=${encodeURIComponent(apiKey())}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await readJson(response, `IDTK_${action}`)) as {
    idToken?: string;
    localId?: string;
    email?: string;
    error?: { message?: string };
  };
}

/** Firebase Admin REST: create a signed session cookie from an ID token (max 2 weeks). */
export async function createFirebaseSessionCookie(idToken: string, expiresInMs: number): Promise<string> {
  const seconds = Math.min(14 * 24 * 60 * 60, Math.floor(expiresInMs / 1000));
  const token = await getGoogleAccessToken();
  const response = await fetch("https://www.googleapis.com/identitytoolkit/v3/relyingparty/createSessionCookie", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ idToken, expiresIn: `${seconds}s` }),
  });
  const data = (await readJson(response, "IDTK_createSessionCookie")) as { sessionCookie?: string; error?: { message?: string } };
  if (!response.ok || !data.sessionCookie) {
    throw new Error(`FIREBASE_SESSION_COOKIE_ERROR: ${data.error?.message ?? response.status}`);
  }
  return data.sessionCookie;
}

let cachedCerts: { certs: Record<string, string>; expires: number } | null = null;

async function googlePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && cachedCerts.expires > Date.now()) return cachedCerts.certs;
  const response = await fetch(CERT_URL);
  if (!response.ok) throw new Error(`FIREBASE_CERTS_ERROR: ${response.status}`);
  const maxAge = Number((response.headers.get("cache-control") ?? "").match(/max-age=(\d+)/)?.[1] ?? 3600);
  cachedCerts = {
    certs: (await response.json()) as Record<string, string>,
    expires: Date.now() + Math.max(60, maxAge - 60) * 1000,
  };
  return cachedCerts.certs;
}

/** Verifies a Firebase session cookie's RS256 signature and claims locally. */
export async function verifyFirebaseSessionCookie(cookie: string): Promise<DecodedFirebaseSession | null> {
  try {
    const parts = cookie.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64!, "base64url").toString("utf8")) as { alg?: string; kid?: string };
    if (header.alg !== "RS256" || !header.kid) return null;
    const payload = JSON.parse(Buffer.from(payloadB64!, "base64url").toString("utf8")) as {
      sub?: string;
      email?: string;
      name?: string;
      aud?: string;
      iss?: string;
      exp?: number;
      iat?: number;
      user_id?: string;
    };
    if (!payload.sub || !payload.aud || payload.aud !== projectId()) return null;
    if (
      payload.iss !== `https://session.firebase.google.com/${projectId()}` &&
      payload.iss !== `https://securetoken.google.com/${projectId()}`
    ) {
      return null;
    }
    if (!payload.exp || payload.exp * 1000 < Date.now()) return null;

    const certs = await googlePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;
    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    if (!verifier.verify(cert, Buffer.from(sigB64!, "base64url"))) return null;

    return {
      uid: payload.sub,
      email: payload.email ?? payload.user_id ?? "",
      name: payload.name ?? "",
    };
  } catch {
    return null;
  }
}

/** Firebase Admin REST: update a user's password. */
export async function firebaseAdminUpdatePassword(uid: string, password: string): Promise<void> {
  const token = await getGoogleAccessToken();
  const response = await fetch(
    `${IDTK_BASE}/projects/${encodeURIComponent(projectId())}/accounts:update?key=${encodeURIComponent(apiKey())}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ localId: uid, password }),
    },
  );
  if (!response.ok) {
    const data = (await response.json()) as { error?: { message?: string } };
    throw new Error(data.error?.message ?? `updateUser failed (${response.status})`);
  }
}

/** Firebase Admin REST: delete a user. */
export async function firebaseAdminDeleteUser(uid: string): Promise<void> {
  const token = await getGoogleAccessToken();
  const response = await fetch(
    `${IDTK_BASE}/projects/${encodeURIComponent(projectId())}/accounts:delete?key=${encodeURIComponent(apiKey())}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ localId: uid }),
    },
  );
  if (!response.ok) {
    const data = (await response.json()) as { error?: { message?: string } };
    throw new Error(data.error?.message ?? `deleteUser failed (${response.status})`);
  }
}

// ---------------------------------------------------------------------------
// Firestore REST document conversion
// ---------------------------------------------------------------------------

function docPath(collection: string, docId?: string): string {
  const base = `${FIRESTORE_BASE}/projects/${encodeURIComponent(projectId())}/databases/(default)/documents/${encodeURIComponent(collection)}`;
  return docId ? `${base}/${encodeURIComponent(docId)}` : base;
}

export function toFirestoreValue(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === "string") return { stringValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === "object") {
    return {
      mapValue: {
        fields: Object.fromEntries(
          Object.entries(value as Record<string, unknown>)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, toFirestoreValue(v)]),
        ),
      },
    };
  }
  return { stringValue: String(value) };
}

export function fromFirestoreValue(value: Record<string, unknown>): unknown {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("nullValue" in value) return null;
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value) {
    return (((value.arrayValue as { values?: Record<string, unknown>[] }).values) ?? []).map(fromFirestoreValue);
  }
  if ("mapValue" in value) {
    const fields = (value.mapValue as { fields?: Record<string, Record<string, unknown>> }).fields ?? {};
    return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, fromFirestoreValue(v)]));
  }
  return null;
}

interface FirestoreDoc {
  name: string;
  fields?: Record<string, Record<string, unknown>>;
}

function decodeDoc(doc: FirestoreDoc): { key: string; row: Record<string, unknown> } {
  const key = doc.name.slice(doc.name.lastIndexOf("/") + 1);
  const row: Record<string, unknown> = { id: key };
  for (const [k, v] of Object.entries(doc.fields ?? {})) row[k] = fromFirestoreValue(v);
  return { key, row };
}

export async function firestoreListDocuments(collection: string): Promise<{ key: string; row: Record<string, unknown> }[]> {
  const token = await getGoogleAccessToken();
  const out: { key: string; row: Record<string, unknown> }[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 10; page++) {
    const url = new URL(docPath(collection));
    url.searchParams.set("pageSize", "300");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`FIRESTORE_LIST_ERROR: ${response.status}`);
    const data = (await readJson(response, `FIRESTORE_LIST_${collection}`)) as { documents?: FirestoreDoc[]; nextPageToken?: string };
    for (const doc of data.documents ?? []) out.push(decodeDoc(doc));
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

export async function firestoreGetDocument(
  collection: string,
  docId: string,
): Promise<{ key: string; row: Record<string, unknown> } | null> {
  const token = await getGoogleAccessToken();
  const response = await fetch(docPath(collection, docId), { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`FIRESTORE_GET_ERROR: ${response.status}`);
  return decodeDoc((await readJson(response, `FIRESTORE_GET_${collection}`)) as unknown as FirestoreDoc);
}

export async function firestoreSetDocument(collection: string, docId: string, row: Record<string, unknown>): Promise<void> {
  const token = await getGoogleAccessToken();
  const fields = Object.fromEntries(
    Object.entries(row)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, toFirestoreValue(v)]),
  );
  const response = await fetch(docPath(collection, docId), {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields }),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`FIRESTORE_SET_${collection}_${docId}: ${response.status} ${text.slice(0, 200)}`);
  }
}

export async function firestoreDeleteDocument(collection: string, docId: string): Promise<void> {
  const token = await getGoogleAccessToken();
  const response = await fetch(docPath(collection, docId), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok && response.status !== 404) throw new Error(`FIRESTORE_DELETE_ERROR: ${response.status}`);
}
