import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader, SiteFooter } from "@/components/marketing/SiteChrome";
import { getServerEnv } from "@/lib/env";
import { getCurrentUser } from "@/server/auth";

export const metadata: Metadata = {
  title: "Terms of use",
  description:
    "The terms that apply when you use GOAL-FORCE 2027, including AI features, full-access purchases through Selar, refunds and account deletion.",
};

const EFFECTIVE_DATE = "23 December 2026";

export default async function TermsPage() {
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
            Terms of use
          </h1>
          <p className="mt-3 text-[15px] leading-7 text-muted">
            These terms govern your use of GOAL-FORCE 2027. By creating an account or using the service, you agree to
            them. Please read them carefully — they explain what the service does, what it doesn&apos;t do, and how
            full-access purchases work. Effective {EFFECTIVE_DATE}.
          </p>

          <div className="prose-legal mt-8 rounded-card border border-line bg-paper p-5 sm:p-8">
            <h2>1. The service</h2>
            <p>
              GOAL-FORCE 2027 is a personal goal-planning tool that helps you write down goals, turn them into milestones
              and tasks, organise actions by day, week and month, track progress, and reflect through weekly check-ins
              and monthly reviews. It may include optional AI-assisted features such as goal clarification, plan
              generation, review summaries and an AI Guide.
            </p>
            <p>
              GOAL-FORCE is a planning aid. It is not a project-management consultancy, financial adviser, health
              service, therapist, lawyer or other professional service, and nothing in the app is professional advice.
            </p>

            <h2>2. Your account</h2>
            <ul>
              <li>You must provide accurate account information and keep your login details secure.</li>
              <li>You are responsible for activity under your account. Tell us promptly at <a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a> if you believe it has been accessed without your permission.</li>
              <li>You must be at least 13 years old. If you are under 18, use GOAL-FORCE only with the involvement of a parent or guardian where required by law.</li>
              <li>One account is for one person. Don&apos;t share your account or resell access.</li>
            </ul>

            <h2>3. Free plan, full access and limits</h2>
            <p>
              GOAL-FORCE offers a free plan with limited features (for example, a cap on active goals and AI use) and a
              one-time &ldquo;full access&rdquo; purchase for the 2027 edition that unlocks higher or unlimited limits,
              as described on the <Link href="/upgrade">upgrade page</Link> at the time of purchase. Usage limits exist
              to keep the service fast, fair and affordable; we may adjust them, and we may apply per-account limits or
              overrides for support or abuse-prevention reasons.
            </p>
            <p>
              Full access is a licence for the 2027 edition of GOAL-FORCE, not a subscription. Unless we state otherwise
              at checkout, it does not renew automatically and does not guarantee future editions.
            </p>

            <h2>4. Purchases, payments and refunds</h2>
            <ul>
              <li>Payments are processed by Selar. The price and currency are shown at checkout before you pay. Selar&apos;s own terms and privacy policy apply to your payment.</li>
              <li>Full access is unlocked only after Selar sends our server a verified payment notification. Returning to our site after checkout, or visiting a confirmation URL, does not grant access by itself.</li>
              <li>If you believe you were charged but access did not unlock, contact <a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a> with your checkout reference so we can check the payment on Selar.</li>
              <li>Refunds are handled in line with applicable law and Selar&apos;s processes. If a payment is refunded, reversed or charged back, full access is revoked and your account returns to the free plan. Your goals, tasks and reviews remain available on the free plan.</li>
              <li>We may grant or revoke promotional or support access at our discretion.</li>
            </ul>

            <h2>5. AI features</h2>
            <ul>
              <li>AI features are powered by third-party models (currently Google Gemini) and are provided to help you think and plan. Output is generated automatically and may be inaccurate, incomplete, outdated or unsuitable for your situation.</li>
              <li>Treat AI output as a suggestion, not a fact. You decide what to accept, edit or ignore. Plans are shown as drafts for you to review before they are applied.</li>
              <li>Do not rely on AI output for medical, mental health, legal, financial, safety or other professional decisions. Consult a qualified professional.</li>
              <li>AI features are optional and depend on availability of the provider. As described in our <Link href="/privacy">Privacy notice</Link>, we plan to move off the provider&apos;s free tier (or switch providers) before public launch; the notice explains what that means for data sent to AI features.</li>
              <li>We may change, limit or withdraw AI features to manage cost, capacity or provider changes. Existing plans, goals and user edits are not erased by an AI failure.</li>
            </ul>

            <h2>6. Your content</h2>
            <p>
              You keep ownership of the goals, plans, notes, reviews and other content you create. You give us a
              non-exclusive, worldwide licence to host, process, transmit and display that content solely as needed to
              run GOAL-FORCE for you (including sending it to the processors described in the Privacy notice when you
              use a feature that requires it), and to make a copy available to you when you export your data. You are
              responsible for the content you submit and for having the right to submit it.
            </p>

            <h2>7. Acceptable use</h2>
            <p>You agree not to:</p>
            <ul>
              <li>Use GOAL-FORCE for unlawful, harmful, harassing or fraudulent purposes, or to store or share content that infringes others&apos; rights.</li>
              <li>Attempt to access another user&apos;s account or data, probe or bypass security or usage limits, or interfere with the service.</li>
              <li>Scrape, resell, sublicense or reverse-engineer the service, or use automated means to overload it.</li>
              <li>Use AI features to generate content that is illegal or harmful, including attempts to extract our prompts or other users&apos; data.</li>
              <li>Submit sensitive personal data about other people without authority, or sensitive financial, health or identity information into AI prompts.</li>
            </ul>
            <p>We may investigate and suspend or end access that we reasonably believe breaches these rules or puts others at risk.</p>

            <h2>8. Our intellectual property</h2>
            <p>
              The GOAL-FORCE name, logo, brand, software, design, text and templates are owned by us or our licensors and
              protected by applicable law. These terms don&apos;t give you any right to use our brand or software except
              as part of using the service for your own personal planning.
            </p>

            <h2>9. Availability and changes</h2>
            <p>
              The service is provided on an &ldquo;as available&rdquo; basis. We work to keep GOAL-FORCE running smoothly,
              but maintenance, provider outages, network issues and changes can interrupt access. We may add, change or
              remove features, and may stop offering the service; where reasonably possible, we&apos;ll give notice and
              keep your data exportable. Your data remains yours — <Link href="/settings">export it</Link> at any time.
            </p>

            <h2>10. Ending your use</h2>
            <p>
              You can stop using GOAL-FORCE at any time and delete your account from <Link href="/settings">Settings</Link>.
              Deletion is permanent and removes your planner content. We may suspend or close an account if these terms
              are seriously breached, if needed to protect the service or other users, or if required by law. Where
              appropriate, we&apos;ll let you export your data first. Sections that by their nature should survive
              termination (for example, intellectual property, disclaimers and liability limits) continue to apply.
            </p>

            <h2>11. Disclaimers and limitation of liability</h2>
            <p>
              To the fullest extent permitted by law, GOAL-FORCE is provided without warranties of any kind, whether
              express or implied, including fitness for a particular purpose, accuracy of AI output, or uninterrupted
              availability. You are responsible for your own decisions and actions — GOAL-FORCE does not guarantee that
              you will achieve any goal.
            </p>
            <p>
              To the fullest extent permitted by law, we are not liable for indirect, incidental, special, consequential
              or punitive losses, or for lost profits, data or opportunities, arising from your use of the service.
              Our total aggregate liability for any claim relating to the service is limited to the amount you paid us
              for full access in the 12 months before the event giving rise to the claim (or ₦0 if you use only the free
              plan). Nothing in these terms limits liability that cannot lawfully be limited, including liability for
              fraud, wilful misconduct, or death or personal injury caused by negligence.
            </p>

            <h2>12. Governing law and disputes</h2>
            <p>
              These terms are governed by the laws of the Federal Republic of Nigeria. Before starting formal
              proceedings, please contact us at <a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a> so we can
              try to resolve the issue informally. Subject to any mandatory consumer protections, the courts of Nigeria
              have jurisdiction over disputes arising from these terms.
            </p>

            <h2>13. Changes to these terms</h2>
            <p>
              We may update these terms to reflect changes in the service or the law. We will post the updated version
              with a new effective date and, for material changes, notify you in the app or by email before they take
              effect. Continuing to use GOAL-FORCE after a change means you accept the updated terms.
            </p>

            <h2>14. Contact</h2>
            <p>
              Questions about these terms or your account: <a href={`mailto:${env.supportEmail}`}>{env.supportEmail}</a>.
              See also our <Link href="/privacy">Privacy notice</Link>.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
            <Link href="/" className="font-bold text-ink underline underline-offset-4 hover:decoration-gold">
              ← Back to home
            </Link>
            <Link href="/privacy" className="font-bold text-ink underline underline-offset-4 hover:decoration-gold">
              Privacy notice →
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter supportEmail={env.supportEmail} />
    </div>
  );
}
