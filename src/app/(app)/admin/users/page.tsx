import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Search, UserRound, Users } from "lucide-react";
import { AdminNav } from "@/components/admin/AdminShared";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState, PageHeader } from "@/components/ui/Layout";
import { formatTimestampInZone } from "@/lib/domain/dates";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { requireAdmin } from "@/server/auth";
import { getAppSettings } from "@/server/services/access";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Users — Admin",
  description: "Search and manage GOAL-FORCE accounts.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 20;
const ADMIN_TZ = "Africa/Lagos";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  timezone: string;
  role: string;
  edition_year: number;
  onboarded_at: string | null;
  created_at: string;
}

function pageHref(q: string, page: number): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/admin/users?${qs}` : "/admin/users";
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  await requireAdmin();
  const query = await searchParams;
  const rawQ = (query.q ?? "").trim().slice(0, 80);
  const settings = await getAppSettings();

  if (!isAdminConfigured()) {
    return (
      <div className="grid gap-6">
        <PageHeader eyebrow="Staff only" title="Users" description="Search and manage accounts." />
        <AdminNav current="users" />
        <Alert tone="warning" title="Admin data isn't connected on this deployment">
          Add <code className="font-bold">SUPABASE_SERVICE_ROLE_KEY</code> on the server to manage accounts.
        </Alert>
      </div>
    );
  }

  const admin = await createAdminClient();
  const isUuid = UUID_RE.test(rawQ);
  const term = rawQ.replace(/[%_,()\\"]/g, " ").trim();
  const parsedPage = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);

  function baseQuery() {
    let q = admin
      .from("profiles")
      .select("id, email, display_name, timezone, role, edition_year, onboarded_at, created_at", { count: "exact" });
    if (term && isUuid) q = q.or(`display_name.ilike.%${term}%,email.ilike.%${term}%,id.eq.${rawQ}`);
    else if (term) q = q.or(`display_name.ilike.%${term}%,email.ilike.%${term}%`);
    else if (isUuid) q = q.eq("id", rawQ);
    return q.order("created_at", { ascending: false });
  }

  const first = await baseQuery().range((parsedPage - 1) * PAGE_SIZE, parsedPage * PAGE_SIZE - 1);
  const total = first.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  let page = parsedPage;
  let rows = (first.data ?? []) as UserRow[];
  if (page > totalPages) {
    page = totalPages;
    const retry = await baseQuery().range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    rows = (retry.data ?? []) as UserRow[];
  }

  const ids = rows.map((row) => row.id);
  let entitledIds = new Set<string>();
  if (ids.length > 0) {
    const { data: entitlements } = await admin
      .from("entitlements")
      .select("user_id")
      .eq("status", "active")
      .eq("product_key", settings.edition.productKey)
      .in("user_id", ids);
    entitledIds = new Set(
      ((entitlements ?? []) as { user_id: string }[]).map((row) => row.user_id),
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Staff only"
        title="Users"
        description="Search accounts by display name or email. Open an account to see plan, usage counts, overrides and billing history."
      />
      <AdminNav current="users" />

      <form method="get" action="/admin/users" role="search" className="flex flex-wrap items-center gap-2">
        <label htmlFor="admin-user-search" className="sr-only">
          Search users by name or email
        </label>
        <div className="relative min-w-0 flex-1 basis-[240px]">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            id="admin-user-search"
            name="q"
            type="search"
            defaultValue={rawQ}
            maxLength={80}
            placeholder="Search by name or email…"
            className="h-10 w-full rounded-lg border border-line-strong bg-paper pl-9 pr-3 text-sm text-ink placeholder:text-muted/70 focus:border-ink"
          />
        </div>
        <button type="submit" className={buttonClasses("dark", "md")}>
          Search
        </button>
        {rawQ ? (
          <Link href="/admin/users" className={buttonClasses("ghost", "md")}>
            Clear
          </Link>
        ) : null}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
        <p>
          {rawQ ? (
            <>
              <strong className="font-bold text-ink">{total}</strong> account{total === 1 ? "" : "s"} matching “{rawQ}”
            </>
          ) : (
            <>
              <strong className="font-bold text-ink">{total}</strong> account{total === 1 ? "" : "s"} in total
            </>
          )}
        </p>
        {totalPages > 1 ? (
          <p>
            Page {page} of {totalPages}
          </p>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Users aria-hidden className="h-5 w-5" />}
          title={rawQ ? "No accounts match that search" : "No accounts yet"}
          description={
            rawQ
              ? "Check the spelling, or try searching with an email address or part of a name."
              : "New sign-ups will appear here as soon as they create an account."
          }
          action={
            rawQ ? (
              <Link href="/admin/users" className={buttonClasses("outline", "md")}>
                Clear search
              </Link>
            ) : undefined
          }
        />
      ) : (
        <section aria-label="Users" className="overflow-hidden rounded-card border border-line bg-paper">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-line bg-sand/60 text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted">
                  <th scope="col" className="px-5 py-3">User</th>
                  <th scope="col" className="px-3 py-3">Plan</th>
                  <th scope="col" className="px-3 py-3">Role</th>
                  <th scope="col" className="px-3 py-3">Onboarding</th>
                  <th scope="col" className="px-3 py-3">Joined</th>
                  <th scope="col" className="px-5 py-3 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const entitled = entitledIds.has(row.id);
                  return (
                    <tr key={row.id} className="border-b border-line last:border-b-0 hover:bg-sand/30">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sand text-ink">
                            <UserRound aria-hidden className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-bold text-ink">{row.display_name || "(no name)"}</p>
                            <p className="truncate text-[12.5px] text-muted">{row.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <Badge tone={entitled ? "success" : "neutral"}>{entitled ? "Full access" : "Free"}</Badge>
                      </td>
                      <td className="px-3 py-3.5">
                        {row.role === "admin" ? <Badge tone="dark">Admin</Badge> : <span className="text-muted">User</span>}
                      </td>
                      <td className="px-3 py-3.5">
                        {row.onboarded_at ? (
                          <span className="text-ink-soft">Done</span>
                        ) : (
                          <Badge tone="warning">Not finished</Badge>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-[12.5px] text-muted">
                        {formatTimestampInZone(row.created_at, ADMIN_TZ)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link href={`/admin/users/${row.id}`} className={buttonClasses("outline", "sm")}>
                          Open
                          <ArrowRight aria-hidden className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {totalPages > 1 ? (
        <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3">
          {page > 1 ? (
            <Link href={pageHref(rawQ, page - 1)} className={buttonClasses("outline", "sm")}>
              <ArrowLeft aria-hidden className="h-3.5 w-3.5" />
              Previous
            </Link>
          ) : (
            <span className={buttonClasses("outline", "sm", "pointer-events-none opacity-45")}>
              <ArrowLeft aria-hidden className="h-3.5 w-3.5" />
              Previous
            </span>
          )}
          <span className="text-[13px] font-bold text-muted">
            {page} / {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={pageHref(rawQ, page + 1)} className={buttonClasses("outline", "sm")}>
              Next
              <ArrowRight aria-hidden className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <span className={buttonClasses("outline", "sm", "pointer-events-none opacity-45")}>
              Next
              <ArrowRight aria-hidden className="h-3.5 w-3.5" />
            </span>
          )}
        </nav>
      ) : null}
    </div>
  );
}
