export type AdminRole = "super_admin" | "admin" | "editor";

export interface AdminUser {
  id: number;
  name: string;
  username: string;
  email: string;
  role: AdminRole;
  status: "active" | "inactive";
  lastLoginAt: string | null;
}

/** Light course list for dropdowns and access checklists. */
export interface CategoryOption {
  id: number;
  name: string;
  slug: string;
  color: string;
  isActive: boolean;
}

export interface AdminCategory {
  id: number;
  name: string;
  slug: string;
  color: string;
  description: string | null;
  heroTitle1: string | null;
  heroTitle2: string | null;
  heroBlurb: string | null;
  heroLevel: string | null;
  featuredVideoId: number | null;
  isActive: boolean;
  sortOrder: number;
  videoCount: number;
  publishedCount: number;
  memberCount: number;
  updatedAt: string;
}

export interface AdminVideo {
  id: number;
  categoryId: number;
  categoryName: string;
  categoryColor: string;
  title: string;
  slug: string;
  description: string | null;
  topic: string | null;
  durationSec: number;
  hasVideoFile: boolean;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  fileSizeBytes: number | null;
  mimeType: string | null;
  status: "draft" | "published";
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  chapters?: { title: string; startSec: number }[];
}

export interface MemberCourse {
  categoryId: number;
  name: string;
  slug: string;
  color: string;
  expiresAt: string | null;
  active: boolean;
}

export interface Member {
  id: number;
  name: string;
  username: string;
  email: string;
  phone: string | null;
  status: "active" | "inactive";
  lastLoginAt: string | null;
  createdAt: string;
  courses: MemberCourse[];
  /** Single videos this user may watch, outside their courses. */
  videos: MemberVideo[];
}

export interface MemberVideo {
  videoId: number;
  title: string;
  categoryId: number;
  categoryName: string;
  categoryColor: string;
  expiresAt: string | null;
  active: boolean;
}

export interface DashboardData {
  counts: {
    categories: number;
    activeCategories: number;
    videos: number;
    published: number;
    drafts: number;
    users: number;
    activeUsers: number;
    pendingRequests: number;
  };
  perCategory: { name: string; total: number; published: number }[];
  recentVideos: AdminVideo[];
  activity: { id: number; who: string; what: string; subject: string | null; at: string }[];
}

export interface AccessRequest {
  id: number;
  user: { id: number; name: string; username: string; email: string; phone: string | null };
  scope: "video" | "course";
  video: { id: number; title: string } | null;
  course: { id: number; name: string; color: string };
  message: string | null;
  status: "pending" | "approved" | "rejected";
  grantedScope: "video" | "course" | null;
  adminNote: string | null;
  handledBy: string | null;
  handledAt: string | null;
  createdAt: string;
}
