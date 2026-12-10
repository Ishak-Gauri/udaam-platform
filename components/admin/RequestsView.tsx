"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, apiRequest, ApiError, type Pagination } from "@/lib/api";
import type { AccessRequest } from "@/types/admin";
import { refreshPendingCount } from "./AdminShell";
import {
  ActionButton,
  Badge,
  Button,
  Card,
  ColorChip,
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

type Tab = "pending" | "approved" | "rejected" | "";

const TABS: { value: Tab; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "", label: "All" },
];

export function RequestsView() {
  const toast = useToast();
  const [query, setQuery] = useState({ status: "pending" as Tab, search: "", page: 1, limit: 12 });
  const [searchInput, setSearchInput] = useState("");
  const [items, setItems] = useState<AccessRequest[] | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [approving, setApproving] = useState<AccessRequest | null>(null);
  const [rejecting, setRejecting] = useState<AccessRequest | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery((q) => (q.search === searchInput ? q : { ...q, search: searchInput, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let alive = true;
    const p = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
    if (query.status) p.set("status", query.status);
    if (query.search) p.set("search", query.search);
    apiRequest<AccessRequest[]>(`/admin/access-requests?${p}`)
      .then((r) => {
        if (!alive) return;
        setItems(r.data);
        setPagination(r.pagination ?? null);
        setError(null);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [query, reloadKey]);

  const reload = useCallback(() => {
    setReloadKey((k) => k + 1);
    refreshPendingCount();
  }, []);

  return (
    <>
      <PageHeader
        title="Access requests"
        description="Users ask for access from a locked video on the website. Approve to give them that video or the whole course."
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-fit rounded-lg border border-slate-300 bg-white p-1" role="tablist" aria-label="Request status">
          {TABS.map((t) => (
            <button
              key={t.label}
              type="button"
              role="tab"
              aria-selected={query.status === t.value}
              onClick={() => setQuery((q) => ({ ...q, status: t.value, page: 1 }))}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                query.status === t.value ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search user, email, video or course…"
          aria-label="Search requests"
          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-[15px] outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30 sm:w-80"
        />
      </div>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !items ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title={query.status === "pending" ? "No pending requests" : "No requests found"}
          text="When a user clicks “Request access” on a locked video, it shows up here."
        />
      ) : (
        <>
          {/* Phones: cards */}
          <ul className="space-y-3 lg:hidden">
            {items.map((r) => (
              <li key={r.id}>
                <Card className="p-4">
                  <RequestSummary r={r} />
                  <RequestActions r={r} onApprove={() => setApproving(r)} onReject={() => setRejecting(r)} />
                </Card>
              </li>
            ))}
          </ul>

          {/* Desktop: table */}
          <Card className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Requested</th>
                  <th className="px-4 py-3 font-medium">Message</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((r) => (
                  <tr key={r.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium">{r.user.name}</p>
                      <a href={`mailto:${r.user.email}`} className="text-xs text-blue-700 hover:underline">{r.user.email}</a>
                      <p className="text-xs text-slate-500">
                        @{r.user.username}
                        {r.user.phone && ` · ${r.user.phone}`}
                      </p>
                    </td>
                    <td className="max-w-[260px] px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {r.scope === "video" ? "Single video" : "Whole course"}
                      </p>
                      {r.video && r.scope === "video" && <p className="mt-0.5 line-clamp-2 font-medium">{r.video.title}</p>}
                      <div className="mt-1">
                        <ColorChip color={r.course.color}>{r.course.name}</ColorChip>
                      </div>
                    </td>
                    <td className="max-w-[260px] px-4 py-3 text-slate-600">
                      {r.message ? <p className="line-clamp-3 whitespace-pre-line">{r.message}</p> : <span className="text-slate-400">—</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(r.createdAt)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge r={r} />
                    </td>
                    <td className="px-4 py-3">
                      <RequestActions r={r} onApprove={() => setApproving(r)} onReject={() => setRejecting(r)} align="end" />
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
              onChange={(page) => setQuery((q) => ({ ...q, page }))}
              onLimitChange={(limit) => setQuery((q) => ({ ...q, limit, page: 1 }))}
            />
          )}
        </>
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
    </>
  );
}

function StatusBadge({ r }: { r: AccessRequest }) {
  if (r.status === "pending") return <Badge tone="amber">Pending</Badge>;
  if (r.status === "approved")
    return (
      <span className="flex flex-col gap-0.5">
        <Badge tone="green">Approved · {r.grantedScope === "course" ? "course" : "video"}</Badge>
        {r.handledBy && <span className="text-xs text-slate-500">by {r.handledBy}</span>}
      </span>
    );
  return (
    <span className="flex flex-col gap-0.5">
      <Badge tone="red">Rejected</Badge>
      {r.adminNote && <span className="max-w-[180px] text-xs text-slate-500">“{r.adminNote}”</span>}
    </span>
  );
}

function RequestSummary({ r }: { r: AccessRequest }) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{r.user.name}</p>
          <a href={`mailto:${r.user.email}`} className="block truncate text-xs text-blue-700">{r.user.email}</a>
        </div>
        <StatusBadge r={r} />
      </div>
      <div className="mt-3 rounded-lg bg-slate-50 p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {r.scope === "video" ? "Single video" : "Whole course"} · {formatDate(r.createdAt)}
        </p>
        {r.video && r.scope === "video" && <p className="mt-0.5 font-medium">{r.video.title}</p>}
        <div className="mt-1">
          <ColorChip color={r.course.color}>{r.course.name}</ColorChip>
        </div>
        {r.message && <p className="mt-2 whitespace-pre-line text-sm text-slate-600">“{r.message}”</p>}
      </div>
    </div>
  );
}

function RequestActions({
  r,
  onApprove,
  onReject,
  align = "start",
}: {
  r: AccessRequest;
  onApprove: () => void;
  onReject: () => void;
  align?: "start" | "end";
}) {
  if (r.status !== "pending") return null;
  return (
    <div className={`mt-3 flex flex-wrap gap-2 lg:mt-0 ${align === "end" ? "lg:justify-end" : ""}`}>
      <ActionButton tone="publish" onClick={onApprove}>Approve</ActionButton>
      <ActionButton tone="delete" onClick={onReject}>Reject</ActionButton>
    </div>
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
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="h-11 rounded-lg border border-slate-300 px-3"
          />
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
