import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotPasswordForm } from "@/components/auth/AuthForms";
import { Alert } from "@/components/ui/Alert";
import { isSupabaseConfigured } from "@/lib/env";
import { requestPasswordResetAction } from "@/server/actions/auth";

export const metadata: Metadata = {
  title: "Reset your password",
  description: "Request a password reset link for your GOAL-FORCE 2027 account.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Forgot your password?"
      subtitle="Enter the email you signed up with and we'll send you a link to choose a new password."
      footer={
        <p>
          Remembered it?{" "}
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
      <ForgotPasswordForm action={requestPasswordResetAction} />
    </AuthShell>
  );
}
