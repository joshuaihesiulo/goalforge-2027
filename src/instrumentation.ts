/**
 * Pre-warms the embedded demo database in the background at server startup so
 * the ~10s PGlite WASM initialization overlaps with Next.js boot and the user
 * opening a browser. Does nothing in production (Supabase configured).
 */
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  void (async () => {
    try {
      const { isDemoMode } = await import("@/lib/env");
      if (!isDemoMode()) return;
      const { getDemoDb } = await import("@/lib/demo/bootstrap");
      await getDemoDb();
    } catch {
      // Initialization errors are surfaced on the first request instead.
    }
  })();
}
