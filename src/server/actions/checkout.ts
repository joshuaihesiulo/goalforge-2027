"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { formError, type FormState } from "@/lib/forms";
import { requireProfile } from "@/server/auth";
import { trackEvent } from "@/server/services/analytics";
import { createCheckoutIntent } from "@/server/services/payments";

/**
 * Creates a pending payment intent and sends the user to Selar's hosted
 * checkout. Access is only granted later by the verified webhook.
 */
export async function startCheckoutAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  void _prev;
  void _formData;
  const { user, profile } = await requireProfile();
  const result = await createCheckoutIntent({ id: user.id, email: profile.email });
  if (!result.ok) {
    if (result.alreadyEntitled) redirect("/upgrade?already=1");
    return formError(result.error);
  }
  // Remember this browser's pending reference so /upgrade/complete can poll
  // its status even when the provider doesn't echo the reference back.
  try {
    const cookieStore = await cookies();
    cookieStore.set("gf_checkout_ref", result.reference, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  } catch {
    // Non-fatal: the return page also accepts ?reference= from the URL.
  }
  await trackEvent(user.id, "checkout_started", { provider: "selar" });
  redirect(result.url);
}
