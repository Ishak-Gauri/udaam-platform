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
  /** Can play: has an uploaded file OR a video link */
  hasVideoFile: boolean;
  source?: "file" | "link" | null;
  /** YouTube / Vimeo / Google Drive / direct link (when source = "link") */
  externalUrl?: string | null;
  provider?: string | null;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  fileSizeBytes: number | null;
  mimeType: string | null;
  status: "draft" | "published";
  /** This video is its course's featured video (big player on /videos/<course>) */
  isCourseFeatured?: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  chapters?: { title: string; startSec: number }[];
}

/** GET/PUT /admin/categories/:id/featured — the course page player. */
export interface CourseFeatured {
  categoryId: number;
  /** Chosen by admin; null = Automatic */
  video: AdminVideo | null;
  /** What Automatic shows: the first published video of the course */
  automatic: AdminVideo | null;
  /** The video the course page really shows right now */
  liveVideoId: number | null;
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
  /** Top 8 courses by number of videos */
  perCategory: { id: number; name: string; color: string; isActive: boolean; total: number; published: number; users: number }[];
  /** Latest 5 pending access requests */
  latestRequests: AccessRequest[];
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

// ---- Website: home page featured block (Admin → Home page) ----
export interface HomeSettings {
  mode: "manual" | "latest";
  videoId: number | null;
  heroTitle: string;
  heroSubtitle: string;
  sideTitle: string;
  sideBlurb: string;
  level: string;
  footerEyebrow: string;
  footerText: string;
  showChapters: boolean;
}

export interface HomeVideoSummary {
  id: number;
  slug: string;
  title: string;
  status: "draft" | "published";
  hasFile: boolean;
  durationSec: number;
  categoryName: string;
  categoryActive: boolean;
}

export interface HomeAdminData {
  settings: HomeSettings;
  defaults: HomeSettings;
  selectedVideo: HomeVideoSummary | null;
  liveVideo: HomeVideoSummary | null;
  warnings: string[];
  updatedAt: string | null;
  updatedBy: string | null;
}
