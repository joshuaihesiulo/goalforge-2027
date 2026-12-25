import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader, SiteFooter } from "@/components/marketing/SiteChrome";
import { getServerEnv } from "@/lib/env";
import { getCurrentUser } from "@/server/auth";

export const metadata: Metadata = {
  title: "Privacy notice",
  description:
    "How GOAL-FORCE 2027 collects, uses, shares and protects your account data, goals, notes and reviews — and how to export or delete them.",
};

const EFFECTIVE_DATE = "23 December 2026";

export default async function PrivacyPage() {
  const [user, env] = await Promise.all([getCurrentUser(), Promise.resolve(getServerEnv())]);
  const signedIn = Boolean(user);

  return (
    <div className="flex min-h-dvh flex-col bg-sand">
      <MarketingHeader signedIn={signedIn} />
      <main id="main-content" className="flex-1">
        <div className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
          <p className="eyebrow flex items-center gap-2 text-muted">
            <span aria-hidden className="h-0.5 w-5 bg-gold" />
            Trust
          </p>
          <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Privacy notice
          </h1>
          <p className="mt-3 text-[15px] leading-7 text-muted">
            Your goals, plans, notes and reviews are personal. This notice explains what GOAL-FORCE 2027 collects, why we
            collect it, who processes it on our behalf, and the choices you have. Effective {EFFECTIVE_DATE}.
          </p>

          <div className="prose-legal mt-8 rounded-card border border-line bg-paper p-5 sm:p-8">
            <h2>1. Who we are</h2>
            <p>
              GOAL-FORCE 2027 (&ldquo;GOAL-FORCE&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) is a personal goal-planning
              service for the 2027 edition. For the purposes of the Nigeria Data Protection Act 2023 (NDPA), we act as
              the data controller for the personal data described in this notice. You can reach us about any privacy
              matter at{" "}
              <a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a>.
            </p>

            <h2>2. What we collect</h2>
            <ul>
              <li>
                <strong>Account details:</strong> your email address, display name, time zone, and authentication
                credentials. Passwords are handled by our authentication provider (Supabase Auth) and are never stored
                in readable form by us.
              </li>
              <li>
                <strong>Onboarding answers:</strong> the focus areas, ambitions, motivation, experience level, weekly
                time available, resources and obstacles you choose to provide. Every step is optional and skippable.
              </li>
              <li>
                <strong>Planner content:</strong> goals, categories, milestones, tasks, task notes, recurring rules,
                progress updates, plan drafts, weekly check-ins and monthly reviews you create or save.
              </li>
              <li>
                <strong>AI feature data:</strong> the text you send to AI features (goal clarification, plan
                generation, review summaries and AI Guide messages), the replies returned to you, and a record of each
                AI request (its type, provider, model, status and response time) so we can enforce limits and fix
                errors.
              </li>
              <li>
                <strong>Reminders and preferences:</strong> the notification options you choose and a record of
                reminders sent so we don&apos;t send duplicates.
              </li>
              <li>
                <strong>Billing records:</strong> if you buy full access, we receive your name or email, payment
                reference, amount, currency, status (paid, refunded, failed) and the payment provider&apos;s
                transaction identifier from Selar. Card details are entered on Selar&apos;s checkout and never reach
                our servers.
              </li>
              <li>
                <strong>Usage and security records:</strong> basic product analytics events (for example, &ldquo;goal
                created&rdquo; with non-sensitive properties), automated logs, and an audit log of administrative
                actions.
              </li>
            </ul>

            <h2>3. How we use it</h2>
            <ul>
              <li>To create and secure your account, sign you in and let you reset your password.</li>
              <li>To run your planner: store your goals, plans, tasks and reviews, and show Today, Week and Month views.</li>
              <li>To provide AI features you request, using only the context saved to your own account.</li>
              <li>To send the in-app and email reminders you ask for, and to send essential service messages.</li>
              <li>To process payments, confirm them on our server and manage entitlements, refunds and support.</li>
              <li>To keep the service reliable and fair: enforce usage limits, prevent abuse and fraud, and debug errors.</li>
              <li>To understand which features are used so we can improve GOAL-FORCE, using aggregated or non-sensitive signals.</li>
            </ul>
            <p>
              We do not sell your personal data, and we do not use your private goals, notes, check-ins or AI messages to
              train our own or anyone else&apos;s shared AI models.
            </p>

            <h2>4. AI processing and the important safeguard</h2>
            <p>
              AI features are powered by Google&apos;s Gemini API through a server-side adapter. To give a useful
              answer, the relevant text you entered (for example, a goal description or a Guide message) and a limited
              set of your saved planner context are sent to Google for processing. AI features are optional — the
              planner works without them — and we ask that you do not enter highly sensitive information (such as full
              health records, card or bank details, government ID numbers) into AI prompts.
            </p>
            <p>
              <strong>Launch gate:</strong> during pre-launch testing, GOAL-FORCE may run on Gemini&apos;s free tier.
              Under the free tier, Google may use prompts and responses to improve its products. Before public launch
              we will either move to a paid/zero-retention tier or switch to a provider with equivalent data
              protections, and update this notice. Until that switch is complete, AI features are available only for
              evaluation with non-sensitive information.
            </p>

            <h2>5. Who processes data on our behalf</h2>
            <p>We share personal data only with service providers that help us operate GOAL-FORCE, under their own terms and data protection agreements:</p>
            <ul>
              <li><strong>Supabase</strong> — authentication and database hosting. Row-level security restricts every private record to the account that created it.</li>
              <li><strong>Vercel</strong> — application hosting and delivery.</li>
              <li><strong>Google (Gemini API)</strong> — AI text generation for features you choose to use, subject to the safeguard in section 4.</li>
              <li><strong>Resend</strong> — delivery of notification and account emails, if email reminders are enabled.</li>
              <li><strong>Selar</strong> — checkout, payment processing and payment notifications. Selar handles your card details under its own privacy policy.</li>
            </ul>
            <p>
              Some of these providers process data outside Nigeria. Where that happens, we rely on their contractual
              safeguards for cross-border transfers. We may also disclose data if the law requires it, or to protect
              the rights, safety and security of our users and the service.
            </p>

            <h2>6. What administrators can see</h2>
            <p>
              Administrators can see account details (email, display name, time zone, role), plan and entitlement
              status, usage counts, payment records and webhook events so they can support you, handle a payment issue
              or apply a limit override. Administrators cannot browse your private goal text, task notes, check-ins,
              monthly reviews or AI Guide messages through the admin tools by default. Every administrative action on an
              account is recorded in an audit log.
            </p>

            <h2>7. Cookies and local storage</h2>
            <p>
              We use strictly necessary cookies to keep you signed in (Supabase session cookies) and a short-lived
              checkout reference cookie so we can show your payment confirmation. We do not use advertising cookies or
              third-party tracking pixels.
            </p>

            <h2>8. How long we keep data</h2>
            <p>
              We keep your planner data for as long as your account exists. When you delete your account, we delete
              your profile, onboarding answers, goals, milestones, tasks, progress updates, reviews, plan drafts, AI
              Guide conversation and notifications. Payment and webhook records may be retained for accounting,
              tax and dispute purposes after account deletion; if so, they are no longer linked to a live account.
              Backup copies are overwritten on our providers&apos; normal backup cycle. When you delete a single goal it
              is hidden immediately and can be restored from the undo banner; it is not shown anywhere else in the app.
            </p>

            <h2>9. How we protect data</h2>
            <ul>
              <li>Database row-level security on every private table, scoped to your authenticated user ID.</li>
              <li>Privileged keys and API secrets are kept server-side only and are never sent to the browser.</li>
              <li>Payment confirmation is based on a server-verified webhook from Selar; a checkout redirect alone never unlocks access.</li>
              <li>External input is validated, and AI responses are checked before anything is saved.</li>
              <li>Administrative access is role-gated and logged.</li>
            </ul>
            <p>
              No method of transmission or storage is completely secure, so we cannot promise absolute security. If we
              become aware of a breach affecting your personal data, we will notify you and the relevant regulator as
              required by law.
            </p>

            <h2>10. Your rights</h2>
            <p>Under the NDPA and similar laws, you can ask to:</p>
            <ul>
              <li><strong>Access and export</strong> your data. You can download a JSON copy of your account data right now from <Link href="/settings">Settings → Export my data</Link>.</li>
              <li><strong>Correct</strong> inaccurate details in <Link href="/settings">Settings</Link>, your <Link href="/onboarding?edit=1">planning profile</Link>, or by contacting us.</li>
              <li><strong>Delete</strong> your account and its data from <Link href="/settings">Settings → Delete account</Link>.</li>
              <li><strong>Object or restrict</strong> certain processing, or withdraw consent for optional features like AI or email reminders, by turning them off or contacting us.</li>
              <li><strong>Complain</strong> to the Nigeria Data Protection Commission (NDPC) or your local data protection authority.</li>
            </ul>
            <p>
              To exercise a right that isn&apos;t self-service, email{" "}
              <a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a> from the address linked to your account.
              We aim to respond within 30 days.
            </p>

            <h2>11. Children</h2>
            <p>
              GOAL-FORCE is not directed at children under 13, and we do not knowingly collect their personal data. If
              you are between 13 and 18, use GOAL-FORCE only with the involvement of a parent or guardian as required by
              the law where you live. If you believe a child has given us personal data, contact us and we will delete
              it.
            </p>

            <h2>12. Changes to this notice</h2>
            <p>
              We may update this notice as the service or the law changes. We will post the new version here with a new
              effective date and, for significant changes, notify you in the app or by email before they take effect.
            </p>

            <h2>13. Contact</h2>
            <p>
              Questions, requests or concerns: <a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a>. See also
              our <Link href="/terms">Terms of use</Link>.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
            <Link href="/" className="font-bold text-ink underline underline-offset-4 hover:decoration-gold">
              ← Back to home
            </Link>
            <Link href="/terms" className="font-bold text-ink underline underline-offset-4 hover:decoration-gold">
              Terms of use →
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter supportEmail={env.supportEmail} />
    </div>
  );
}
