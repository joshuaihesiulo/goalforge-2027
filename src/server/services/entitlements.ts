import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { PRODUCT_KEY } from "@/lib/domain/access";
import type { Entitlement } from "@/lib/db/types";

export async function getActiveEntitlement(
  userId: string,
  productKey: string = PRODUCT_KEY,
): Promise<Entitlement | null> {
  const admin = await createAdminClient();
  const { data } = await admin
    .from("entitlements")
    .select("*")
    .eq("user_id", userId)
    .eq("product_key", productKey)
    .eq("status", "active")
    .order("granted_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as Entitlement | null) ?? null;
}

/**
 * Grants an entitlement if the user does not already have an active one.
 * Idempotent: duplicate calls (webhook replays, double clicks) return the
 * existing active entitlement with created=false.
 */
export async function grantEntitlement(params: {
  userId: string;
  source: "selar" | "admin" | "promo";
  grantedBy?: string | null;
  paymentId?: string | null;
  notes?: string;
  productKey?: string;
  expiresAt?: string | null;
}): Promise<{ entitlement: Entitlement; created: boolean }> {
  const admin = await createAdminClient();
  const productKey = params.productKey ?? PRODUCT_KEY;

  const existing = await getActiveEntitlement(params.userId, productKey);
  if (existing) return { entitlement: existing, created: false };

  const { data, error } = await admin
    .from("entitlements")
    .insert({
      user_id: params.userId,
      product_key: productKey,
      status: "active",
      source: params.source,
      payment_id: params.paymentId ?? null,
      granted_by: params.grantedBy ?? null,
      notes: params.notes ?? "",
      expires_at: params.expiresAt ?? null,
    })
    .select("*")
    .single();

  if (error) {
    // Unique index race: someone else granted it first.
    if (error.code === "23505") {
      const raced = await getActiveEntitlement(params.userId, productKey);
      if (raced) return { entitlement: raced, created: false };
    }
    throw new Error(`ENTITLEMENT_GRANT_FAILED: ${error.message}`);
  }
  return { entitlement: data as Entitlement, created: true };
}

/** Revokes all active entitlements for a user/product. Returns how many were revoked. */
export async function revokeActiveEntitlements(
  userId: string,
  productKey: string = PRODUCT_KEY,
): Promise<number> {
  const admin = await createAdminClient();
  const { data, error } = await admin
    .from("entitlements")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("product_key", productKey)
    .eq("status", "active")
    .select("id");
  if (error) throw new Error(`ENTITLEMENT_REVOKE_FAILED: ${error.message}`);
  return (data ?? []).length;
}
