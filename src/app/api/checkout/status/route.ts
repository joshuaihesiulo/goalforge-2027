import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { getCheckoutStatus } from "@/server/services/payments";

export const dynamic = "force-dynamic";

/**
 * Read-only checkout status for the signed-in owner of a reference.
 * Used by the return page to confirm a verified webhook has arrived.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const reference = request.nextUrl.searchParams.get("reference") ?? "";
  const status = await getCheckoutStatus(user.id, reference);
  if (!status) {
    return NextResponse.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}
