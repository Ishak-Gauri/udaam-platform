"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, apiRequest, ApiError, fieldError, type Pagination } from "@/lib/api";
import type { AdminCategory } from "@/types/admin";
import { canManage, useAdmin } from "./AdminShell";
import { CourseFeaturedSummary, CourseVideoDialog, useCourseFeatured } from "./CourseVideoPicker";
import {
  ActionButton,
  Badge,
  Button,
  Card,
  ColorChip,
  ColorPicker,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Modal,
  PageHeader,
  Pager,
  RowMenu,
  Skeleton,
  TextArea,
  TextInput,
  Toggle,
  actionLinkClass,
  slugify,
  useToast,
} from "./ui";

type FormState = {
  name: string;
  slug: string;
  color: string;
  description: string;
  heroTitle1: string;
  heroTitle2: string;
  heroBlurb: string;
  heroLevel: string;
  featuredVideoId: string;
  isActive: boolean;
  sortOrder: string;
};

const EMPTY: FormState = {
  name: "",
  slug: "",
  color: "#2563EB",
  description: "",
  heroTitle1: "",
  heroTitle2: "",
  heroBlurb: "",
  heroLevel: "",
  featuredVideoId: "",
  isActive: true,
  sortOrder: "0",
};

export function CategoriesView() {
  const admin = useAdmin();
  const manage = canManage(admin.role);
  const toast = useToast();

  const [items, setItems] = useState<AdminCategory[] | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState({ search: "", page: 1, limit: 12 });
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<AdminCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminCategory | null>(null);
  const [picking, setPicking] = useState<AdminCategory | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  // Debounced search: the server does the filtering, so this scales to thousands of courses.
  useEffect(() => {
    const t = setTimeout(() => setQuery((q) => (q.search === searchInput ? q : { ...q, search: searchInput, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let alive = true;
    const p = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
    if (query.search) p.set("search", query.search);
    apiRequest<AdminCategory[]>(`/admin/categories?${p}`)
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

  const visible = items ?? [];
  // S.No. continues across pages (page 2 starts at 13 when 12 rows per page)
  const serial = (i: number) => (query.page - 1) * query.limit + i + 1;

  async function toggle(c: AdminCategory, isActive: boolean) {
    try {
      const updated = await api<AdminCategory>(`/admin/categories/${c.id}/status`, { method: "PATCH", json: { isActive } });
      setItems((list) => list?.map((x) => (x.id === c.id ? updated : x)) ?? null);
      toast("success", `${c.name} is now ${isActive ? "Active (shown on the website)" : "Inactive (hidden from the website)"}`);
    } catch (e) {
      toast("error", (e as Error).message);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/admin/categories/${deleting.id}`, { method: "DELETE" });
      toast("success", "Course deleted");
      load();
      setDeleting(null);
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Courses"
        description="Each course is a category of videos. Users get access per course."
        action={manage && <Button onClick={() => setEditing("new")}>+ New course</Button>}
      />

      <div className="mb-4 max-w-sm">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search courses…"
          aria-label="Search courses"
          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-[15px] outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-400/30"
        />
      </div>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !items ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          title={query.search ? "No courses match your search" : "No courses yet"}
          text={query.search ? undefined : "Create your first course, then upload videos into it."}
          action={manage && !query.search && <Button onClick={() => setEditing("new")}>+ New course</Button>}
        />
      ) : (
        <>
          {/* Phones: cards */}
          <ul className="space-y-3 md:hidden">
            {visible.map((c, i) => (
              <li key={c.id}>
                <Card className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 gap-3">
                      <span className="mt-0.5 w-6 shrink-0 text-right text-sm tabular-nums text-slate-400">{serial(i)}.</span>
                      <div className="min-w-0">
                      <ColorChip color={c.color}>{c.name}</ColorChip>
                      <p className="mt-1 truncate text-xs text-slate-500">/videos/{c.slug} · Order {c.sortOrder}</p>
                      </div>
                    </div>
                    {manage ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={`text-xs ${c.isActive ? "text-slate-700" : "text-slate-400"}`}>{c.isActive ? "Active" : "Inactive"}</span>
                        <Toggle checked={c.isActive} onChange={(v) => toggle(c, v)} label={`${c.name} status`} />
                      </div>
                    ) : (
                      <Badge tone={c.isActive ? "green" : "slate"}>{c.isActive ? "Active" : "Inactive"}</Badge>
                    )}
                  </div>
                  <p className="mt-3 text-sm text-slate-600">
                    {c.publishedCount}/{c.videoCount} videos published · {c.memberCount} users
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link href={`/admin/videos?categoryId=${c.id}`} className={actionLinkClass("view")}>
                      Videos ({c.videoCount})
                    </Link>
                    {manage && (
                      <>
                        <ActionButton tone="edit" onClick={() => setEditing(c)}>Edit</ActionButton>
                        <ActionButton tone="delete" onClick={() => setDeleting(c)}>Delete</ActionButton>
                      </>
                    )}
                  </div>
                </Card>
              </li>
            ))}
          </ul>

          {/* Tablet/desktop: table */}
          <Card className="hidden md:block">
            <table className="data-table fit text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="w-[64px] px-4 py-3 text-right font-medium">S.No.</th>
                  <th className="px-4 py-3 font-medium">Course</th>
                  <th className="w-[84px] px-4 py-3 text-right font-medium">Videos</th>
                  <th className="hidden w-[108px] px-4 py-3 text-right font-medium xl:table-cell">Published</th>
                  <th className="w-[80px] px-4 py-3 text-right font-medium">Users</th>
                  <th className="hidden w-[76px] px-4 py-3 text-right font-medium lg:table-cell" title="Display order on the website (smaller = first)">Order</th>
                  <th className="w-[128px] px-4 py-3 font-medium" title="Active = shown on the website">Status</th>
                  <th className="w-[124px] px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((c, i) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">{serial(i)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5 [overflow-wrap:normal]">
                        <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: c.color }} aria-hidden />
                        <div className="min-w-0">
                          <Link
                            href={`/admin/videos?categoryId=${c.id}`}
                            className="block truncate font-medium text-ink hover:underline"
                            title={`${c.name} — open its videos`}
                          >
                            {c.name}
                          </Link>
                          <p className="truncate text-xs text-slate-400">/videos/{c.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{c.videoCount.toLocaleString("en-IN")}</td>
                    <td className="hidden px-4 py-2.5 text-right tabular-nums text-slate-600 xl:table-cell">
                      {c.publishedCount.toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{c.memberCount.toLocaleString("en-IN")}</td>
                    <td className="hidden px-4 py-2.5 text-right tabular-nums text-slate-500 lg:table-cell">{c.sortOrder}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        {manage && <Toggle checked={c.isActive} onChange={(v) => toggle(c, v)} label={`${c.name} status: ${c.isActive ? "Active" : "Inactive"}`} />}
                        <span className={`whitespace-nowrap text-[13px] ${c.isActive ? "text-slate-700" : "text-slate-400"}`}>{c.isActive ? "Active" : "Inactive"}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-2">
                        {manage ? (
                          <>
                            <ActionButton tone="edit" onClick={() => setEditing(c)}>Edit</ActionButton>
                            <RowMenu
                              label={`More actions for ${c.name}`}
                              items={[
                                { label: "Open videos", href: `/admin/videos?categoryId=${c.id}` },
                                { label: "Course page video…", onClick: () => setPicking(c) },
                                { label: "View on website", href: `/videos/${c.slug}` },
                                { label: "Delete course", onClick: () => setDeleting(c), danger: true },
                              ]}
                            />
                          </>
                        ) : (
                          <Link href={`/admin/videos?categoryId=${c.id}`} className={actionLinkClass("view")}>
                            Videos
                          </Link>
                        )}
                      </div>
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

      {picking && (
        <CourseVideoDialog
          course={picking}
          onClose={() => setPicking(null)}
          onSaved={(d) =>
            setItems((list) => list?.map((x) => (x.id === picking.id ? { ...x, featuredVideoId: d.video?.id ?? null } : x)) ?? null)
          }
        />
      )}

      {editing && (
        <CategoryForm
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(_saved, isNew) => {
            toast("success", isNew ? "Course created" : "Course saved");
            setEditing(null);
            load();
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Delete course?"
        message={
          deleting && deleting.videoCount > 0 ? (
            <>
              <strong>{deleting.name}</strong> still has {deleting.videoCount} video(s). Move or delete them first — or
              switch the course off to hide it instead.
            </>
          ) : (
            <>
              This permanently deletes <strong>{deleting?.name}</strong> and removes it from every user&apos;s access.
            </>
          )
        }
        loading={busy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

function CategoryForm({
  category,
  onClose,
  onSaved,
}: {
  category: AdminCategory | null;
  onClose: () => void;
  onSaved: (c: AdminCategory, isNew: boolean) => void;
}) {
  const [form, setForm] = useState<FormState>(() =>
    category
      ? {
          name: category.name,
          slug: category.slug,
          color: category.color,
          description: category.description ?? "",
          heroTitle1: category.heroTitle1 ?? "",
          heroTitle2: category.heroTitle2 ?? "",
          heroBlurb: category.heroBlurb ?? "",
          heroLevel: category.heroLevel ?? "",
          featuredVideoId: category.featuredVideoId ? String(category.featuredVideoId) : "",
          isActive: category.isActive,
          sortOrder: String(category.sortOrder),
        }
      : EMPTY,
  );
  const [slugTouched, setSlugTouched] = useState(!!category);
  const [err, setErr] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  // Course page video: saved on its own (Change → pick → Save), so it works for courses with 1,000+ videos.
  const featured = useCourseFeatured(category ? category.id : null);
  const [picking, setPicking] = useState(false);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    const payload = {
      ...form,
      sortOrder: Number(form.sortOrder) || 0,
      featuredVideoId: form.featuredVideoId ? Number(form.featuredVideoId) : null,
    };
    try {
      const saved = category
        ? await api<AdminCategory>(`/admin/categories/${category.id}`, { method: "PUT", json: payload })
        : await api<AdminCategory>("/admin/categories", { method: "POST", json: payload });
      onSaved(saved, !category);
    } catch (e) {
      setErr(e);
    } finally {
      setSaving(false);
    }
  }

  const general = err instanceof ApiError && !err.fields?.length ? err.message : null;

  return (
    <Modal
      open
      onClose={onClose}
      title={category ? `Edit ${category.name}` : "New course"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="category-form" loading={saving}>
            {category ? "Save changes" : "Create course"}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        {general && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2">{general}</p>
        )}
        <TextInput
          label="Course name"
          required
          value={form.name}
          onChange={(e) => {
            set("name", e.target.value);
            if (!slugTouched) set("slug", slugify(e.target.value));
          }}
          error={fieldError(err, "name")}
        />
        <TextInput
          label="URL slug"
          required
          value={form.slug}
          onChange={(e) => {
            setSlugTouched(true);
            set("slug", e.target.value);
          }}
          hint={`Website: /videos/${form.slug || "…"}`}
          error={fieldError(err, "slug")}
        />
        <div className="sm:col-span-2">
          <ColorPicker value={form.color} onChange={(c) => set("color", c)} />
          {fieldError(err, "color") && <p className="mt-1.5 text-sm text-red-600">{fieldError(err, "color")}</p>}
        </div>
        <div className="sm:col-span-2">
          <TextArea label="Description" value={form.description} onChange={(e) => set("description", e.target.value)} error={fieldError(err, "description")} />
        </div>

        <p className="text-sm font-semibold text-ink sm:col-span-2">Course page banner</p>
        <TextInput label="Heading line 1" placeholder="Build a career that" value={form.heroTitle1} onChange={(e) => set("heroTitle1", e.target.value)} />
        <TextInput label="Heading line 2" placeholder="grows with you." value={form.heroTitle2} onChange={(e) => set("heroTitle2", e.target.value)} />
        <div className="sm:col-span-2">
          <TextInput label="Short text" value={form.heroBlurb} onChange={(e) => set("heroBlurb", e.target.value)} error={fieldError(err, "heroBlurb")} />
        </div>
        <TextInput label="Level label" placeholder="Beginner friendly" value={form.heroLevel} onChange={(e) => set("heroLevel", e.target.value)} />
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 sm:col-span-2">
          {category ? (
            featured.data ? (
              <CourseFeaturedSummary data={featured.data} canChange onChange={() => setPicking(true)} />
            ) : (
              <p className="text-sm text-slate-500">Loading course page video…</p>
            )
          ) : (
            <p className="text-sm text-slate-500">
              <strong className="font-medium text-ink">Course page video:</strong> Automatic (first video). You can pick one after
              the course has videos.
            </p>
          )}
          {fieldError(err, "featuredVideoId") && <p className="mt-1.5 text-sm text-red-600">{fieldError(err, "featuredVideoId")}</p>}
        </div>
        <TextInput
          label="Display order"
          type="number"
          min={0}
          value={form.sortOrder}
          onChange={(e) => set("sortOrder", e.target.value)}
          hint={category ? "Smaller number = shown first" : "Leave 0 to add it at the end"}
        />
        <div className="flex items-center gap-3 pt-7">
          <Toggle checked={form.isActive} onChange={(v) => set("isActive", v)} label="Status" />
          <span className="text-sm text-slate-700">
            Status: <strong className="font-medium">{form.isActive ? "Active" : "Inactive"}</strong>
            <span className="block text-xs text-slate-500">Active courses are shown on the website</span>
          </span>
        </div>
      </form>
      {/* Outside the <form>, so Enter in its search box does not submit the course form */}
      {picking && category && (
        <CourseVideoDialog
          course={category}
          onClose={() => setPicking(false)}
          onSaved={(d) => {
            featured.setData(d);
            set("featuredVideoId", d.video ? String(d.video.id) : "");
          }}
        />
      )}
    </Modal>
  );
}
