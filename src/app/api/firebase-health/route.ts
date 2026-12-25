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
    const { getFirebaseAuth } = await import("@/lib/firebase/admin");
    const users = await getFirebaseAuth().listUsers(1);
    out.adminAuth = `OK (${users.users.length})`;
  } catch (error) {
    out.adminAuth = `ERR: ${error instanceof Error ? error.message : String(error)}`;
  }
  try {
    const { getFirebaseFirestore } = await import("@/lib/firebase/admin");
    const doc = await getFirebaseFirestore().collection("app_settings").doc("limits").get();
    out.firestore = `OK (exists=${doc.exists})`;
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
