import "server-only";

export const dynamic = "force-dynamic";

/** Temporary diagnostic endpoint — removed after Firebase launch verification. */
export async function GET() {
  const raw = process.env.FIREBASE_PRIVATE_KEY ?? "";
  const out: Record<string, unknown> = {
    provider: process.env.DATABASE_PROVIDER ?? "",
    demo: process.env.GOALFORGE_DEMO ?? "",
    hasApiKey: Boolean(process.env.FIREBASE_API_KEY?.trim()),
    hasProjectId: Boolean(process.env.FIREBASE_PROJECT_ID?.trim()),
    hasClientEmail: Boolean(process.env.FIREBASE_CLIENT_EMAIL?.trim()),
    hasPrivateKey: Boolean(raw.trim()),
    privateKeyLen: raw.length,
    privateKeyHasBegin: raw.includes("BEGIN PRIVATE KEY"),
    privateKeyHasLiteralEscapes: raw.includes("\\n"),
    privateKeyHasRealNewlines: raw.includes("\n"),
  };
  try {
    const { getGoogleAccessToken } = await import("@/lib/firebase/rest");
    const token = await getGoogleAccessToken();
    out.adminAuth = `OK (token ${token.length} chars)`;
  } catch (error) {
    out.adminAuth = `ERR: ${error instanceof Error ? error.message : String(error)}`;
  }
  try {
    const { firestoreGetDocument } = await import("@/lib/firebase/rest");
    const doc = await firestoreGetDocument("app_settings", "limits");
    out.firestore = `OK (exists=${Boolean(doc)})`;
  } catch (error) {
    out.firestore = `ERR: ${error instanceof Error ? error.message : String(error)}`;
  }
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(process.env.FIREBASE_API_KEY ?? "")}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestType: "PASSWORD_RESET", email: "nobody@example.com" }),
      },
    );
    out.restAuth = `HTTP ${res.status} ${(await res.text()).slice(0, 160)}`;
  } catch (error) {
    out.restAuth = `ERR: ${error instanceof Error ? error.message : String(error)}`;
  }
  return Response.json(out);
}
