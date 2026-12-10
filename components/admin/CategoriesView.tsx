"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, apiRequest, ApiError, fieldError, type Pagination } from "@/lib/api";
import type { AdminCategory, AdminVideo } from "@/types/admin";
import { canManage, useAdmin } from "./AdminShell";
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
  SelectInput,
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

  async function toggle(c: AdminCategory, isActive: boolean) {
    try {
      const updated = await api<AdminCategory>(`/admin/categories/${c.id}/status`, { method: "PATCH", json: { isActive } });
      setItems((list) => list?.map((x) => (x.id === c.id ? updated : x)) ?? null);
      toast("success", `${c.name} ${isActive ? "is now visible" : "is now hidden"} on the website`);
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
            {visible.map((c) => (
              <li key={c.id}>
                <Card className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <ColorChip color={c.color}>{c.name}</ColorChip>
                      <p className="mt-1 truncate text-xs text-slate-500">/videos/{c.slug}</p>
                    </div>
                    {manage ? (
                      <Toggle checked={c.isActive} onChange={(v) => toggle(c, v)} label={`Show ${c.name} on website`} />
                    ) : (
                      <Badge tone={c.isActive ? "green" : "slate"}>{c.isActive ? "Active" : "Hidden"}</Badge>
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
          <Card className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Course</th>
                  <th className="px-5 py-3 font-medium">Videos</th>
                  <th className="px-5 py-3 font-medium">Users</th>
                  <th className="px-5 py-3 font-medium">Order</th>
                  <th className="px-5 py-3 font-medium">Visible</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} aria-hidden />
                        <div className="min-w-0">
                          <p className="font-medium">{c.name}</p>
                          <p className="text-xs text-slate-500">/videos/{c.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 tabular-nums">
                      <Link href={`/admin/videos?categoryId=${c.id}`} className="hover:underline" title="Open this course's videos">
                        {c.publishedCount} <span className="text-slate-400">/ {c.videoCount}</span>
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 tabular-nums">{c.memberCount}</td>
                    <td className="px-5 py-3.5 tabular-nums">{c.sortOrder}</td>
                    <td className="px-5 py-3.5">
                      {manage ? (
                        <Toggle checked={c.isActive} onChange={(v) => toggle(c, v)} label={`Show ${c.name} on website`} />
                      ) : (
                        <Badge tone={c.isActive ? "green" : "slate"}>{c.isActive ? "Active" : "Hidden"}</Badge>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-2">
                        <Link href={`/admin/videos?categoryId=${c.id}`} className={actionLinkClass("view")}>
                          Videos
                        </Link>
                        {manage && (
                          <>
                            <ActionButton tone="edit" onClick={() => setEditing(c)}>Edit</ActionButton>
                            <ActionButton tone="delete" onClick={() => setDeleting(c)}>Delete</ActionButton>
                          </>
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
  const [videos, setVideos] = useState<AdminVideo[]>([]);
  const [err, setErr] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);

  // Featured-video choices: only videos already in this course.
  useEffect(() => {
    if (!category) return;
    let alive = true;
    api<AdminVideo[]>(`/admin/videos?categoryId=${category.id}&limit=100`)
      .then((v) => alive && setVideos(v))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [category]);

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
        <SelectInput
          label="Featured video"
          value={form.featuredVideoId}
          onChange={(e) => set("featuredVideoId", e.target.value)}
          disabled={!category}
          hint={category ? undefined : "Available after the course has videos"}
          error={fieldError(err, "featuredVideoId")}
        >
          <option value="">— None —</option>
          {videos.map((v) => (
            <option key={v.id} value={v.id}>{v.title}</option>
          ))}
        </SelectInput>
        <TextInput label="Display order" type="number" min={0} value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
        <div className="flex items-center gap-3 pt-7">
          <Toggle checked={form.isActive} onChange={(v) => set("isActive", v)} label="Visible on website" />
          <span className="text-sm text-slate-700">Visible on website</span>
        </div>
      </form>
    </Modal>
  );
}
