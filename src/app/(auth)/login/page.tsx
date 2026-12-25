import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignInForm } from "@/components/auth/AuthForms";
import { Alert } from "@/components/ui/Alert";
import { isSupabaseConfigured } from "@/lib/env";
import { safeNextPath } from "@/lib/site-url";
import { getCurrentUser } from "@/server/auth";
import { signInAction } from "@/server/actions/auth";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to your GOAL-FORCE 2027 goal planner.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; reset?: string }>;
}) {
  const params = await searchParams;
  const next = params.next ? safeNextPath(params.next, "") : "";
  const user = await getCurrentUser();
  if (user) redirect(next || "/home");

  const notice =
    params.error === "link_invalid"
      ? { tone: "error" as const, text: "That link is invalid or has expired. Request a new one and try again." }
      : params.error === "configuration"
        ? { tone: "error" as const, text: "Sign-in isn't connected yet. Add your Supabase keys on the server and try again." }
        : params.reset === "1"
          ? { tone: "success" as const, text: "Your password has been updated. Log in with your new password." }
          : null;

  const signupHref = next ? `/signup?next=${encodeURIComponent(next)}` : "/signup";

  return (
    <AuthShell
      title="Welcome back."
      subtitle="Pick up where you left off — your goals, plans and reviews are waiting."
      footer={
        <p>
          New to GOAL-FORCE?{" "}
          <Link href={signupHref} className="font-bold text-ink underline underline-offset-4 hover:decoration-gold">
            Create a free account
          </Link>
        </p>
      }
    >
      {notice ? (
        <Alert tone={notice.tone} className="mb-5">
          {notice.text}
        </Alert>
      ) : null}
      {!isSupabaseConfigured() ? (
        <Alert tone="warning" title="Accounts aren't connected yet" className="mb-5">
          Add your Supabase project keys to <code className="font-bold">.env.local</code> to enable sign-in.
        </Alert>
      ) : null}
      <SignInForm next={next || undefined} action={signInAction} />
    </AuthShell>
  );
}
