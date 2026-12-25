import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignUpForm } from "@/components/auth/AuthForms";
import { Alert } from "@/components/ui/Alert";
import { isSupabaseConfigured } from "@/lib/env";
import { safeNextPath } from "@/lib/site-url";
import { getCurrentUser } from "@/server/auth";
import { signUpAction } from "@/server/actions/auth";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Start planning your 2027 goals free with GOAL-FORCE.",
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const next = params.next ? safeNextPath(params.next, "") : "";
  const user = await getCurrentUser();
  if (user) redirect(next || "/home");

  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";

  return (
    <AuthShell
      title="Start planning free."
      subtitle="Create your account, answer a few short questions and turn your first goal into a plan you can act on."
      footer={
        <p>
          Already have an account?{" "}
          <Link href={loginHref} className="font-bold text-ink underline underline-offset-4 hover:decoration-gold">
            Log in
          </Link>
        </p>
      }
    >
      {!isSupabaseConfigured() ? (
        <Alert tone="warning" title="Accounts aren't connected yet" className="mb-5">
          Add your Supabase project keys to <code className="font-bold">.env.local</code> to enable sign-up.
        </Alert>
      ) : null}
      <SignUpForm next={next || undefined} action={signUpAction} />
    </AuthShell>
  );
}
