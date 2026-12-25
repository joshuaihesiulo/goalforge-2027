import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/AuthForms";
import { Alert } from "@/components/ui/Alert";
import { isSupabaseConfigured } from "@/lib/env";
import { getCurrentUser } from "@/server/auth";
import { updatePasswordAction } from "@/server/actions/auth";

export const metadata: Metadata = {
  title: "Choose a new password",
  description: "Set a new password for your GOAL-FORCE 2027 account.",
  robots: { index: false, follow: false },
};

export default async function ResetPasswordPage() {
  const user = await getCurrentUser();

  return (
    <AuthShell
      title="Choose a new password."
      subtitle="Use a password you don't reuse elsewhere. You'll be logged in straight after saving."
      footer={
        <p>
          <Link href="/login" className="font-bold text-ink underline underline-offset-4 hover:decoration-gold">
            Back to log in
          </Link>
        </p>
      }
    >
      {!isSupabaseConfigured() ? (
        <Alert tone="warning" title="Accounts aren't connected yet" className="mb-5">
          Add your Supabase project keys to <code className="font-bold">.env.local</code> to enable password resets.
        </Alert>
      ) : null}
      {isSupabaseConfigured() && !user ? (
        <Alert tone="warning" title="Your reset link has expired or hasn't been opened yet" className="mb-5">
          Open the reset link from your email in this browser, or{" "}
          <Link href="/forgot-password" className="font-bold underline underline-offset-2">
            request a new one
          </Link>
          .
        </Alert>
      ) : null}
      <ResetPasswordForm action={updatePasswordAction} />
    </AuthShell>
  );
}
