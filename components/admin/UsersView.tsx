"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, apiRequest, ApiError, fieldError, type Pagination } from "@/lib/api";
import type { AdminVideo, CategoryOption, Member } from "@/types/admin";
import { CourseSelect } from "./CourseSelect";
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
  SelectInput,
  Skeleton,
  TextInput,
  formatDate,
  useToast,
} from "./ui";

export function UsersView() {
  const toast = useToast();
  const [items, setItems] = useState<Member[] | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState({ search: "", status: "", categoryId: "", page: 1 });
  const [editing, setEditing] = useState<Member | "new" | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    api<CategoryOption[]>("/admin/categories/options").then(setCategories).catch(() => undefined);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setQuery((q) => (q.search === searchInput ? q : { ...q, search: searchInput, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let alive = true;
    const p = new URLSearchParams({ page: String(query.page), limit: "12" });
    if (query.search) p.set("search", query.search);
    if (query.status) p.set("status", query.status);
    if (query.categoryId) p.set("categoryId", query.categoryId);
    apiRequest<Member[]>(`/admin/users?${p}`)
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

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  return (
    <>
      <PageHeader
        title="Users & access"
        description="Create website logins and choose which courses each user can watch."
        action={<Button onClick={() => setEditing("new")}>+ New user</Button>}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_240px_auto]">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search name, username or email…"
          aria-label="Search users"
          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-[15px] outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30"
        />
        <CourseSelect
          courses={categories}
          value={query.categoryId}
          onChange={(v) => setQuery((q) => ({ ...q, categoryId: v, page: 1 }))}
          allLabel="Any course access"
          prefix="Has:"
        />
        <select
          aria-label="Filter by status"
          value={query.status}
          onChange={(e) => setQuery((q) => ({ ...q, status: e.target.value, page: 1 }))}
          className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-[15px]"
        >
          <option value="">All users</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : !items ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No users found"
          text="Create a user, give them a password and choose their courses. They log in on the website's /login page."
          action={<Button onClick={() => setEditing("new")}>+ New user</Button>}
        />
      ) : (
        <>
          <ul className="space-y-3 lg:hidden">
            {items.map((u) => (
              <li key={u.id}>
                <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-5 sm:px-5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-navy-800 text-sm font-semibold uppercase text-gold-200">
                      {u.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium">
                        <span className="truncate">{u.name}</span>
                        {u.status === "inactive" && <Badge tone="red">Inactive</Badge>}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        @{u.username} · {u.email}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 sm:max-w-[45%] sm:justify-end">
                    {u.courses.length === 0 && u.videos.length === 0 ? (
                      <span className="text-xs text-slate-400">No access yet</span>
                    ) : (
                      <>
                        {u.courses.map((c) =>
                          c.active ? (
                            <ColorChip
                              key={c.categoryId}
                              color={c.color}
                              title={c.expiresAt ? `Until ${formatDate(c.expiresAt)}` : "No expiry"}
                            >
                              {c.name}
                              {c.expiresAt && ` · till ${formatDate(c.expiresAt)}`}
                            </ColorChip>
                          ) : (
                            <Badge key={c.categoryId} tone="slate">{c.name} · expired</Badge>
                          ),
                        )}
                        {u.videos.length > 0 && (
                          <Badge tone="slate">
                            + {u.videos.length} single video{u.videos.length === 1 ? "" : "s"}
                          </Badge>
                        )}
                      </>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <p className="text-xs text-slate-400 sm:hidden">Last login: {formatDate(u.lastLoginAt)}</p>
                    <ActionButton tone="access" onClick={() => setEditing(u)}>Edit & access</ActionButton>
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
                  <th className="px-3 py-3 font-medium">User</th>
                  <th className="hidden px-3 py-3 font-medium xl:table-cell">Contact</th>
                  <th className="px-3 py-3 font-medium">Courses</th>
                  <th className="hidden w-[76px] px-3 py-3 text-center font-medium xl:table-cell" title="Single videos given outside courses">Videos</th>
                  <th className="w-[96px] px-3 py-3 font-medium">Status</th>
                  <th className="hidden w-[124px] px-3 py-3 font-medium xl:table-cell">Last login</th>
                  <th className="w-[140px] px-3 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-navy-800 text-sm font-semibold uppercase text-gold-200">
                          {u.name.slice(0, 1)}
                        </span>
                        <div className="min-w-0 [overflow-wrap:normal]">
                          <p className="truncate font-medium">{u.name}</p>
                          <p className="truncate text-xs text-slate-500">@{u.username}</p>
                          {/* Contact + extra info on screens where those columns are hidden */}
                          <a href={`mailto:${u.email}`} title={u.email} className="block truncate text-xs text-blue-700 hover:underline xl:hidden">{u.email}</a>
                          <p className="text-xs text-slate-400 xl:hidden">
                            {u.videos.length > 0 && `${u.videos.length} single video${u.videos.length === 1 ? "" : "s"} · `}
                            Last login {formatDate(u.lastLoginAt)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3 py-3 [overflow-wrap:normal] xl:table-cell">
                      <a href={`mailto:${u.email}`} title={u.email} className="block truncate text-blue-700 hover:underline">{u.email}</a>
                      {u.phone && <p className="text-xs text-slate-500">{u.phone}</p>}
                    </td>
                    <td className="px-3 py-3">
                      {u.courses.length === 0 ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : (
                        <div className="flex flex-col items-start gap-1">
                          {u.courses.map((c) =>
                            c.active ? (
                              <ColorChip key={c.categoryId} color={c.color} title={c.expiresAt ? `Until ${formatDate(c.expiresAt)}` : "No expiry"}>
                                {c.name}
                              </ColorChip>
                            ) : (
                              <Badge key={c.categoryId} tone="slate">{c.name} · expired</Badge>
                            ),
                          )}
                        </div>
                      )}
                    </td>
                    <td className="hidden px-3 py-3 text-center tabular-nums xl:table-cell">
                      {u.videos.length === 0 ? <span className="text-xs text-slate-400">—</span> : u.videos.length}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={u.status === "active" ? "green" : "red"}>{u.status === "active" ? "Active" : "Inactive"}</Badge>
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-3 text-slate-600 xl:table-cell">{formatDate(u.lastLoginAt)}</td>
                    <td className="px-3 py-3 text-right">
                      <ActionButton tone="access" onClick={() => setEditing(u)}>Edit & access</ActionButton>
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
              limit={12}
              onChange={(page) => setQuery((q) => ({ ...q, page }))}
            />
          )}
        </>
      )}

      {editing && (
        <UserForm
          key={editing === "new" ? "new" : editing.id}
          user={editing === "new" ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={(isNew) => {
            toast("success", isNew ? "User created" : "User saved");
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}

type Grant = { checked: boolean; expiresAt: string };
type VideoGrant = { videoId: number; title: string; categoryName: string; categoryColor: string; expiresAt: string };

function UserForm({
  user,
  categories,
  onClose,
  onSaved,
}: {
  user: Member | null;
  categories: CategoryOption[];
  onClose: () => void;
  onSaved: (isNew: boolean) => void;
}) {
  const [name, setName] = useState(user?.name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<Member["status"]>(user?.status ?? "active");
  const [grants, setGrants] = useState<Record<number, Grant>>(() => {
    const g: Record<number, Grant> = {};
    for (const c of user?.courses ?? []) {
      g[c.categoryId] = { checked: true, expiresAt: c.expiresAt ? c.expiresAt.slice(0, 10) : "" };
    }
    return g;
  });
  const [videoGrants, setVideoGrants] = useState<VideoGrant[]>(() =>
    (user?.videos ?? []).map((v) => ({
      videoId: v.videoId,
      title: v.title,
      categoryName: v.categoryName,
      categoryColor: v.categoryColor,
      expiresAt: v.expiresAt ? v.expiresAt.slice(0, 10) : "",
    })),
  );
  const [courseFilter, setCourseFilter] = useState("");
  const [coursePage, setCoursePage] = useState(1);
  const [tab, setTab] = useState<"profile" | "courses" | "videos">("profile");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<unknown>(null);

  const setGrant = (id: number, patch: Partial<Grant>) =>
    setGrants((g) => {
      const prev: Grant = g[id] ?? { checked: false, expiresAt: "" };
      return { ...g, [id]: { ...prev, ...patch } };
    });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    const courses = Object.entries(grants)
      .filter(([, g]) => g.checked)
      // Expiry dates are end-of-day in the admin's local time.
      .map(([id, g]) => ({
        categoryId: Number(id),
        expiresAt: g.expiresAt ? new Date(`${g.expiresAt}T23:59:59`).toISOString() : null,
      }));
    const videos = videoGrants.map((v) => ({
      videoId: v.videoId,
      expiresAt: v.expiresAt ? new Date(`${v.expiresAt}T23:59:59`).toISOString() : null,
    }));
    const payload = { name, username, email, phone, courses, videos, ...(user ? { status, password } : { password }) };
    try {
      if (user) await api(`/admin/users/${user.id}`, { method: "PUT", json: payload });
      else await api("/admin/users", { method: "POST", json: payload });
      onSaved(!user);
    } catch (e2) {
      setErr(e2);
    } finally {
      setSaving(false);
    }
  }

  const general = err instanceof ApiError && !err.fields?.length ? err.message : null;
  const selectedCount = Object.values(grants).filter((g) => g.checked).length;

  return (
    <Modal
      open
      onClose={onClose}
      title={user ? `Manage ${user.name}` : "New user"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="user-form" loading={saving}>
            {user ? "Save changes" : "Create user"}
          </Button>
        </>
      }
    >
      {/* Tabs */}
      <div className="-mt-1 mb-5 flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1" role="tablist" aria-label="User sections">
        {(
          [
            ["profile", "Profile"],
            ["courses", `Courses (${selectedCount})`],
            ["videos", `Single videos (${videoGrants.length})`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition ${
              tab === value ? "bg-white text-ink shadow-sm" : "text-slate-600 hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form id="user-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        {general && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2">{general}</p>}
        {err instanceof ApiError && err.fields?.length && tab !== "profile" ? (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2">
            Please check the Profile tab — some fields need fixing.
          </p>
        ) : null}

        <div className={tab === "profile" ? "contents" : "hidden"}>
        <TextInput label="Full name" required value={name} onChange={(e) => setName(e.target.value)} error={fieldError(err, "name")} />
        <TextInput
          label="Username"
          required
          autoCapitalize="none"
          value={username}
          onChange={(e) => setUsername(e.target.value.toLowerCase())}
          hint="Used to log in on the website"
          error={fieldError(err, "username")}
        />
        <TextInput label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={fieldError(err, "email")} />
        <TextInput label="Phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={fieldError(err, "phone")} />
        <TextInput
          label={user ? "New password" : "Password"}
          type="text"
          autoComplete="new-password"
          required={!user}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={user ? "Leave empty to keep the current password. Changing it logs the user out." : "10+ characters with upper case, lower case and a number. Share it with the user."}
          error={fieldError(err, "password")}
        />
        {user ? (
          <SelectInput
            label="Account status"
            value={status}
            onChange={(e) => setStatus(e.target.value as Member["status"])}
            hint={status === "inactive" ? "The user can't log in and is logged out everywhere" : undefined}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </SelectInput>
        ) : (
          <div />
        )}

        </div>

        {tab === "courses" && (
          <CourseAccessList
            categories={categories}
            grants={grants}
            setGrant={setGrant}
            filter={courseFilter}
            setFilter={(v) => {
              setCourseFilter(v);
              setCoursePage(1);
            }}
            page={coursePage}
            setPage={setCoursePage}
          />
        )}

        {tab === "videos" && (
          <VideoAccessPicker grants={videoGrants} onChange={setVideoGrants} />
        )}
      </form>
    </Modal>
  );
}

/**
 * Give access to individual videos (outside the user's courses).
 * Searches the server, so it works with any number of videos.
 */
function VideoAccessPicker({ grants, onChange }: { grants: VideoGrant[]; onChange: (g: VideoGrant[]) => void }) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<AdminVideo[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = term.trim();
    if (q.length < 2) return;
    let alive = true;
    const t = setTimeout(() => {
      setSearching(true);
      api<AdminVideo[]>(`/admin/videos?search=${encodeURIComponent(q)}&limit=8&sort=title`)
        .then((r) => alive && setResults(r))
        .catch(() => alive && setResults([]))
        .finally(() => alive && setSearching(false));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [term]);

  const chosen = new Set(grants.map((g) => g.videoId));
  const showResults = term.trim().length >= 2;

  return (
    <fieldset className="sm:col-span-2">
      <legend className="mb-1 text-sm font-semibold text-ink">
        Single videos <span className="font-normal text-slate-500">({grants.length} selected)</span>
      </legend>
      <p className="mb-2 text-xs text-slate-500">Give access to specific videos without giving the whole course.</p>

      <input
        type="search"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        placeholder="Search a video by title to add…"
        aria-label="Search videos to give access"
        className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30"
      />

      {showResults && (
        <ul className="mt-2 max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
          {searching && results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-slate-500">Searching…</li>
          ) : results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-slate-500">No videos match “{term.trim()}”.</li>
          ) : (
            results.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{v.title}</p>
                  <ColorChip color={v.categoryColor}>{v.categoryName}</ColorChip>
                </div>
                {chosen.has(v.id) ? (
                  <span className="text-xs font-medium text-emerald-700">Added ✓</span>
                ) : (
                  <ActionButton
                    tone="publish"
                    onClick={() =>
                      onChange([
                        ...grants,
                        { videoId: v.id, title: v.title, categoryName: v.categoryName, categoryColor: v.categoryColor, expiresAt: "" },
                      ])
                    }
                  >
                    + Add
                  </ActionButton>
                )}
              </li>
            ))
          )}
        </ul>
      )}

      {grants.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {grants.map((g) => (
            <li key={g.videoId} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{g.title}</p>
                <ColorChip color={g.categoryColor}>{g.categoryName}</ColorChip>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  Until
                  <input
                    type="date"
                    value={g.expiresAt}
                    onChange={(e) =>
                      onChange(grants.map((x) => (x.videoId === g.videoId ? { ...x, expiresAt: e.target.value } : x)))
                    }
                    className="h-9 rounded-lg border border-slate-300 px-2 text-sm"
                  />
                </label>
                <ActionButton tone="delete" onClick={() => onChange(grants.filter((x) => x.videoId !== g.videoId))}>
                  Remove
                </ActionButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

const COURSES_PER_PAGE = 12;

/** Course checklist with search and pages of 12, so it works with 1000+ courses. */
function CourseAccessList({
  categories,
  grants,
  setGrant,
  filter,
  setFilter,
  page,
  setPage,
}: {
  categories: CategoryOption[];
  grants: Record<number, Grant>;
  setGrant: (id: number, patch: Partial<Grant>) => void;
  filter: string;
  setFilter: (v: string) => void;
  page: number;
  setPage: (p: number) => void;
}) {
  const q = filter.trim().toLowerCase();
  const filtered = categories.filter((c) => !q || c.name.toLowerCase().includes(q));
  // Selected courses first, then the rest in order.
  const sorted = [...filtered.filter((c) => grants[c.id]?.checked), ...filtered.filter((c) => !grants[c.id]?.checked)];
  const totalPages = Math.max(1, Math.ceil(sorted.length / COURSES_PER_PAGE));
  const current = Math.min(page, totalPages);
  const rows = sorted.slice((current - 1) * COURSES_PER_PAGE, current * COURSES_PER_PAGE);

  return (
    <fieldset className="sm:col-span-2">
      <legend className="sr-only">Course access</legend>
      <p className="mb-3 text-xs text-slate-500">
        Whole course = every video in it, including videos added later. To give only some videos of a course, use the{" "}
        <strong>Single videos</strong> tab instead.
      </p>
      <input
        type="search"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder={`Search ${categories.length} courses…`}
        aria-label="Search courses"
        className="mb-3 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30"
      />
      {categories.length === 0 ? (
        <p className="text-sm text-slate-500">Create a course first.</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">No courses match “{filter}”.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {rows.map((c) => {
            const g = grants[c.id];
            return (
              <li key={c.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={!!g?.checked}
                    onChange={(e) => setGrant(c.id, { checked: e.target.checked })}
                    className="size-4 accent-[var(--color-gold-500)]"
                  />
                  <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden />
                  <span>
                    <span className="font-medium">{c.name}</span>
                    {!c.isActive && <span className="block text-xs text-slate-500">Hidden on website</span>}
                  </span>
                </label>
                {g?.checked && (
                  <label className="flex items-center gap-2 pl-7 text-sm text-slate-600 sm:pl-0">
                    Until
                    <input
                      type="date"
                      value={g.expiresAt}
                      onChange={(e) => setGrant(c.id, { expiresAt: e.target.value })}
                      className="h-9 rounded-lg border border-slate-300 px-2 text-sm"
                    />
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 flex items-center justify-between text-sm text-slate-500">
        <span>Leave the date empty for no expiry.</span>
        {totalPages > 1 && (
          <span className="flex items-center gap-2">
            <Button type="button" size="sm" variant="secondary" disabled={current <= 1} onClick={() => setPage(current - 1)}>Prev</Button>
            {current} / {totalPages}
            <Button type="button" size="sm" variant="secondary" disabled={current >= totalPages} onClick={() => setPage(current + 1)}>Next</Button>
          </span>
        )}
      </div>
    </fieldset>
  );
}
