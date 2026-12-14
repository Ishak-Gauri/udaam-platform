"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, apiRequest, ApiError, type Pagination } from "@/lib/api";
import type { AccessRequest, CategoryOption } from "@/types/admin";
import { CourseSelect } from "./CourseSelect";
import { refreshPendingCount } from "./AdminShell";
import {
  ActionButton,
  Badge,
  Button,
  Card,
  ColorChip,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  Pager,
  Skeleton,
  TextArea,
  formatDate,
  useToast,
} from "./ui";

type Status = "pending" | "approved" | "rejected" | "";
type Counts = { pending: number; approved: number; rejected: number; all: number };

const TABS: { value: Status; label: string; key: keyof Counts; tone: string }[] = [
  { value: "pending", label: "Pending", key: "pending", tone: "bg-amber-500" },
  { value: "approved", label: "Approved", key: "approved", tone: "bg-emerald-600" },
  { value: "rejected", label: "Rejected", key: "rejected", tone: "bg-red-500" },
  { value: "", label: "All", key: "all", tone: "bg-slate-500" },
];

/** "10 Dec 2026, 4:12 pm" — fixed text (no "x minutes ago"), so rendering stays pure. */
function timeAgo(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function RequestsView() {
  const toast = useToast();
  const [query, setQuery] = useState({ status: "pending" as Status, search: "", categoryId: "", page: 1, limit: 12 });
  const [searchInput, setSearchInput] = useState("");
  const [items, setItems] = useState<AccessRequest[] | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [courses, setCourses] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [approving, setApproving] = useState<AccessRequest | null>(null);
  const [rejecting, setRejecting] = useState<AccessRequest | null>(null);
  const [bulk, setBulk] = useState<"approve" | "reject" | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [viewing, setViewing] = useState<AccessRequest | null>(null);

  useEffect(() => {
    api<CategoryOption[]>("/admin/categories/options").then(setCourses).catch(() => undefined);
  }, []);

  useEffect(() => {
    const t = setTimeout(
      () => setQuery((q) => (q.search === searchInput ? q : { ...q, search: searchInput, page: 1 })),
      300,
    );
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let alive = true;
    const p = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
    if (query.status) p.set("status", query.status);
    if (query.search) p.set("search", query.search);
    if (query.categoryId) p.set("categoryId", query.categoryId);
    apiRequest<AccessRequest[]>(`/admin/access-requests?${p}`)
      .then((r) => {
        if (!alive) return;
        setItems(r.data);
        setPagination(r.pagination ?? null);
        setCounts((r.meta?.counts as Counts | undefined) ?? null);
        setError(null);
      })
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [query, reloadKey]);

  const update = (patch: Partial<typeof query>) => {
    setLoading(true);
    setSelected(new Set());
    setQuery((q) => ({ ...q, ...patch }));
  };

  const reload = useCallback(() => {
    setSelected(new Set());
    setReloadKey((k) => k + 1);
    refreshPendingCount();
  }, []);

  const pendingOnPage = (items ?? []).filter((r) => r.status === "pending");
  const allSelected = pendingOnPage.length > 0 && pendingOnPage.every((r) => selected.has(r.id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(pendingOnPage.map((r) => r.id)));
  const toggleOne = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function runBulk(action: "approve" | "reject", note: string) {
    setBulkBusy(true);
    try {
      const r = await api<{ done: number; skipped: { id: number; reason: string }[] }>("/admin/access-requests/bulk", {
        method: "POST",
        json: { ids: [...selected], action, note },
      });
      toast(
        r.skipped.length ? "error" : "success",
        `${r.done} request${r.done === 1 ? "" : "s"} ${action === "approve" ? "approved" : "rejected"}` +
          (r.skipped.length ? ` · ${r.skipped.length} skipped (${r.skipped[0]?.reason})` : ""),
      );
      setBulk(null);
      reload();
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBulkBusy(false);
    }
  }

  const control =
    "h-11 rounded-lg border border-slate-300 bg-white px-3 text-[15px] outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30";

  return (
    <>
      <PageHeader
        title="Access requests"
        description="Who asked for which video or course. Approve to give access, or reject."
      />

      {/* Status tabs with counts */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Request status">
        {TABS.map((t) => {
          const on = query.status === t.value;
          return (
            <button
              key={t.label}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => update({ status: t.value, page: 1 })}
              className={`flex min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition sm:px-4 sm:py-3 ${
                on ? "border-navy-900 bg-navy-900 text-white shadow" : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <span className="flex items-center gap-2 text-sm font-medium">
                <span className={`size-2 rounded-full ${t.tone}`} aria-hidden />
                {t.label}
              </span>
              <span className="text-base font-semibold tabular-nums sm:text-lg">
                {counts ? counts[t.key].toLocaleString("en-IN") : "–"}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="mb-4 grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_260px]">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search user name, email, username, video or course…"
          aria-label="Search requests"
          className={`${control} w-full`}
        />
        <CourseSelect courses={courses} value={query.categoryId} onChange={(v) => update({ categoryId: v, page: 1 })} allLabel="All courses" />
      </div>

      {/* Bulk bar */}
      {selected.size > 0 && (
        <div className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-navy-900 px-4 py-3 text-white shadow-lg">
          <span className="mr-2 text-sm font-medium">{selected.size} selected</span>
          <ActionButton tone="publish" className="!bg-gold-400 !text-ink !ring-gold-400 hover:!bg-gold-300" onClick={() => setBulk("approve")}>Approve as requested</ActionButton>
          <ActionButton tone="delete" onClick={() => setBulk("reject")}>Reject</ActionButton>
          <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-sm text-white/70 hover:text-white">
            Clear
          </button>
        </div>
      )}

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !items ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title={query.search || query.categoryId ? "No requests match these filters" : query.status === "pending" ? "No pending requests 🎉" : "No requests"}
          text="When a user clicks “Request access” on a locked video, it shows up here."
        />
      ) : (
        <div className={`transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {/* Phones / tablets: cards */}
          <ul className="space-y-3 lg:hidden">
            {items.map((r) => (
              <li key={r.id}>
                <Card className={`p-4 ${selected.has(r.id) ? "ring-2 ring-gold-400" : ""}`}>
                  <div className="flex gap-3">
                    {r.status === "pending" && (
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={() => toggleOne(r.id)}
                        aria-label={`Select request from ${r.user.name}`}
                        className="mt-1 size-4 shrink-0 accent-[var(--color-gold-500)]"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <UserCell r={r} />
                        </div>
                        <div className="max-w-[45%] shrink-0 text-right [&>span]:items-end">
                          <StatusBadge r={r} />
                        </div>
                      </div>
                      <div className="mt-3 rounded-lg bg-slate-50 p-3">
                        <RequestedCell r={r} />
                        {r.message && <p className="mt-2 line-clamp-3 text-sm text-slate-600">“{r.message}”</p>}
                        <p className="mt-2 text-xs text-slate-500">{timeAgo(r.createdAt)}</p>
                      </div>
                      <Actions r={r} onApprove={() => setApproving(r)} onReject={() => setRejecting(r)} onView={() => setViewing(r)} />
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>

          {/* Desktop: table */}
          <Card className="hidden lg:block">
            <table className="data-table fit text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="w-11 px-3 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      disabled={pendingOnPage.length === 0}
                      aria-label="Select all pending requests on this page"
                      className="size-4 accent-[var(--color-gold-500)]"
                    />
                  </th>
                  <th className="px-3 py-3 font-medium">User</th>
                  <th className="px-3 py-3 font-medium">Requested</th>
                  <th className="hidden w-[200px] px-3 py-3 font-medium 2xl:table-cell">Message</th>
                  <th className="hidden w-[158px] px-3 py-3 font-medium xl:table-cell">Requested on</th>
                  <th className="w-[140px] px-3 py-3 font-medium">Status</th>
                  <th className="w-[180px] px-3 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id} className={selected.has(r.id) ? "bg-cream/60" : ""}>
                    <td className="px-3 py-3">
                      {r.status === "pending" && (
                        <input
                          type="checkbox"
                          checked={selected.has(r.id)}
                          onChange={() => toggleOne(r.id)}
                          aria-label={`Select request from ${r.user.name}`}
                          className="size-4 accent-[var(--color-gold-500)]"
                        />
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <UserCell r={r} />
                      <p className="mt-1 text-xs text-slate-400 xl:hidden">{timeAgo(r.createdAt)}</p>
                    </td>
                    <td className="px-3 py-3">
                      <RequestedCell r={r} />
                      {r.message && (
                        <p className="mt-1.5 line-clamp-2 text-xs italic text-slate-500 2xl:hidden" title={r.message}>
                          &ldquo;{r.message}&rdquo;
                        </p>
                      )}
                    </td>
                    <td className="hidden px-3 py-3 text-slate-600 2xl:table-cell">
                      {r.message ? <p className="line-clamp-3" title={r.message}>{r.message}</p> : <span className="text-slate-400">—</span>}
                    </td>
                    <td className="hidden px-3 py-3 text-slate-600 xl:table-cell" title={new Date(r.createdAt).toLocaleString("en-IN")}>
                      {timeAgo(r.createdAt)}
                    </td>
                    <td className="px-3 py-3"><StatusBadge r={r} /></td>
                    <td className="px-3 py-3">
                      <Actions r={r} onApprove={() => setApproving(r)} onReject={() => setRejecting(r)} onView={() => setViewing(r)} align="end" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {pagination && (
            <Pager
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              limit={query.limit}
              onChange={(page) => update({ page })}
              onLimitChange={(limit) => update({ limit, page: 1 })}
            />
          )}
        </div>
      )}

      {approving && (
        <ApproveDialog
          r={approving}
          onClose={() => setApproving(null)}
          onDone={() => {
            toast("success", `Access given to ${approving.user.name}`);
            setApproving(null);
            reload();
          }}
        />
      )}
      {rejecting && (
        <RejectDialog
          r={rejecting}
          onClose={() => setRejecting(null)}
          onDone={() => {
            toast("success", "Request rejected");
            setRejecting(null);
            reload();
          }}
        />
      )}
      {viewing && <DetailsDialog r={viewing} onClose={() => setViewing(null)} />}

      <BulkDialog
        action={bulk}
        count={selected.size}
        busy={bulkBusy}
        onClose={() => setBulk(null)}
        onConfirm={(note) => bulk && runBulk(bulk, note)}
      />
    </>
  );
}

// ---- Cells -------------------------------------------------------------------

function UserCell({ r }: { r: AccessRequest }) {
  return (
    <div className="min-w-0">
      <p className="font-medium">{r.user.name}</p>
      <a href={`mailto:${r.user.email}`} title={r.user.email} className="block truncate text-xs text-blue-700 [overflow-wrap:normal] hover:underline">{r.user.email}</a>
      <p className="truncate text-xs text-slate-500 [overflow-wrap:normal]">
        @{r.user.username}
        {r.user.phone && ` · ${r.user.phone}`}
      </p>
    </div>
  );
}

function RequestedCell({ r }: { r: AccessRequest }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {r.scope === "video" ? "Single video" : "Whole course"}
      </p>
      {r.scope === "video" && r.video && <p className="mt-0.5 line-clamp-2 font-medium">{r.video.title}</p>}
      <div className="mt-1">
        <ColorChip color={r.course.color}>{r.course.name}</ColorChip>
      </div>
    </div>
  );
}

function StatusBadge({ r }: { r: AccessRequest }) {
  if (r.status === "pending") return <Badge tone="amber">Pending</Badge>;
  return (
    <span className="flex min-w-0 flex-col gap-0.5 [overflow-wrap:normal]">
      {r.status === "approved" ? <Badge tone="green">Approved</Badge> : <Badge tone="red">Rejected</Badge>}
      {r.status === "approved" && (
        <span className="text-xs text-slate-600">{r.grantedScope === "course" ? "Course access" : "Video access"}</span>
      )}
      {r.handledBy && (
        <span className="truncate text-xs text-slate-500" title={`by ${r.handledBy}`}>
          by {r.handledBy}
        </span>
      )}
      {r.handledAt && <span className="text-xs tabular-nums text-slate-400">{formatDate(r.handledAt)}</span>}
    </span>
  );
}

function Actions({
  r,
  onApprove,
  onReject,
  onView,
  align = "start",
}: {
  r: AccessRequest;
  onApprove: () => void;
  onReject: () => void;
  onView: () => void;
  align?: "start" | "end";
}) {
  return (
    <div className={`mt-3 flex flex-wrap gap-1.5 lg:mt-0 lg:flex-nowrap ${align === "end" ? "lg:justify-end" : ""}`}>
      {r.status === "pending" ? (
        <>
          <ActionButton tone="publish" onClick={onApprove}>Approve</ActionButton>
          <ActionButton tone="delete" onClick={onReject}>Reject</ActionButton>
        </>
      ) : (
        <ActionButton tone="view" onClick={onView}>Details</ActionButton>
      )}
    </div>
  );
}

// ---- Dialogs -----------------------------------------------------------------

function DetailsDialog({ r, onClose }: { r: AccessRequest; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} title={`Request #${r.id}`}>
      <dl className="grid grid-cols-[120px_1fr] gap-x-4 gap-y-3 text-sm">
        <dt className="text-slate-500">User</dt>
        <dd>{r.user.name} · <a className="text-blue-700" href={`mailto:${r.user.email}`}>{r.user.email}</a></dd>
        <dt className="text-slate-500">Asked for</dt>
        <dd>{r.scope === "video" && r.video ? `Video: ${r.video.title}` : `Whole course`} <ColorChip color={r.course.color}>{r.course.name}</ColorChip></dd>
        <dt className="text-slate-500">Message</dt>
        <dd className="whitespace-pre-line">{r.message || "—"}</dd>
        <dt className="text-slate-500">Requested</dt>
        <dd>{new Date(r.createdAt).toLocaleString("en-IN")}</dd>
        <dt className="text-slate-500">Result</dt>
        <dd><StatusBadge r={r} /></dd>
        {r.adminNote && (
          <>
            <dt className="text-slate-500">Note</dt>
            <dd>{r.adminNote}</dd>
          </>
        )}
      </dl>
    </Modal>
  );
}

function BulkDialog({
  action,
  count,
  busy,
  onClose,
  onConfirm,
}: {
  action: "approve" | "reject" | null;
  count: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  return (
    <ConfirmDialog
      open={!!action}
      title={action === "approve" ? `Approve ${count} request${count === 1 ? "" : "s"}?` : `Reject ${count} request${count === 1 ? "" : "s"}?`}
      confirmLabel={action === "approve" ? "Approve all" : "Reject all"}
      loading={busy}
      onClose={onClose}
      onConfirm={() => onConfirm(note)}
      message={
        <div className="space-y-3">
          <p>
            {action === "approve"
              ? "Each user gets exactly what they asked for: the single video, or the whole course."
              : "The users keep their current access; only these requests are closed."}
          </p>
          <TextArea label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </div>
      }
    />
  );
}

function ApproveDialog({ r, onClose, onDone }: { r: AccessRequest; onClose: () => void; onDone: () => void }) {
  const [grant, setGrant] = useState<"video" | "course">(r.scope === "video" && r.video ? "video" : "course");
  const [expiresAt, setExpiresAt] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api(`/admin/access-requests/${r.id}/approve`, {
        method: "POST",
        json: { grant, note, expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59`).toISOString() : null },
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not approve");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Approve ${r.user.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="approve-form" loading={saving}>Give access</Button>
        </>
      }
    >
      <form id="approve-form" onSubmit={submit} className="space-y-4">
        {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">What should they get?</legend>
          <div className="space-y-2">
            {r.video && (
              <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${grant === "video" ? "border-gold-500 bg-cream" : "border-slate-200"}`}>
                <input type="radio" name="grant" checked={grant === "video"} onChange={() => setGrant("video")} className="mt-1" />
                <span>
                  <span className="block font-medium">Only this video</span>
                  <span className="text-sm text-slate-600">{r.video.title}</span>
                </span>
              </label>
            )}
            <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${grant === "course" ? "border-gold-500 bg-cream" : "border-slate-200"}`}>
              <input type="radio" name="grant" checked={grant === "course"} onChange={() => setGrant("course")} className="mt-1" />
              <span>
                <span className="block font-medium">Whole course</span>
                <span className="text-sm text-slate-600">Every video in {r.course.name}, including future uploads</span>
              </span>
            </label>
          </div>
        </fieldset>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Access until (optional)</span>
          <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="h-11 rounded-lg border border-slate-300 px-3" />
        </label>
        <TextArea label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </form>
    </Modal>
  );
}

function RejectDialog({ r, onClose, onDone }: { r: AccessRequest; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api(`/admin/access-requests/${r.id}/reject`, { method: "POST", json: { note } });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reject");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Reject request?"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="danger" type="submit" form="reject-form" loading={saving}>Reject</Button>
        </>
      }
    >
      <form id="reject-form" onSubmit={submit} className="space-y-4">
        {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <p className="text-sm text-slate-600">
          {r.user.name} asked for {r.scope === "video" && r.video ? `“${r.video.title}”` : `the ${r.course.name} course`}.
        </p>
        <TextArea label="Reason (optional, for your records)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </form>
    </Modal>
  );
}
