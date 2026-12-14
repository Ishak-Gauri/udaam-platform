import { Router } from "express";
import * as adminCtrl from "../controllers/admin.controller.js";
import * as authCtrl from "../controllers/auth.controller.js";
import * as catalogCtrl from "../controllers/catalog.controller.js";
import { health } from "../controllers/health.controller.js";
import * as mediaCtrl from "../controllers/media.controller.js";
import * as memberCtrl from "../controllers/member-auth.controller.js";
import * as siteCtrl from "../controllers/site.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireMember } from "../middleware/member-auth.js";
import { authLimiter, loginLimiter, publicRead } from "../middleware/security.js";
import { videoUpload } from "../middleware/upload.js";

export const apiRouter = Router();

apiRouter.get("/health", health);

// ---- Admin auth (admin panel) ----
const authRouter = Router();
authRouter.post("/login", loginLimiter, authCtrl.login);
authRouter.post("/refresh", authLimiter, authCtrl.refresh);
authRouter.post("/logout", authCtrl.logout);
authRouter.get("/me", requireAuth, authCtrl.me);
authRouter.post("/forgot-password", authLimiter, authCtrl.forgotPassword);
authRouter.post("/reset-password", authLimiter, authCtrl.resetPassword);
authRouter.post("/change-password", requireAuth, authLimiter, authCtrl.changePassword);
authRouter.put("/profile", requireAuth, authLimiter, authCtrl.updateProfile);
apiRouter.use("/auth", authRouter);

// ---- Member auth (website users) ----
const memberRouter = Router();
memberRouter.post("/login", loginLimiter, memberCtrl.login);
memberRouter.post("/refresh", authLimiter, memberCtrl.refresh);
memberRouter.post("/logout", memberCtrl.logout);
memberRouter.get("/me", requireMember, memberCtrl.me);
apiRouter.use("/member-auth", memberRouter);

// ---- Website user: request access to a locked video or course ----
apiRouter.post("/member/access-requests", requireMember, authLimiter, memberCtrl.createAccessRequest);
apiRouter.get("/member/access-requests", requireMember, memberCtrl.myAccessRequests);

// ---- Public catalogue (published videos, active categories) ----
// One-call public feed for website integrations: GET /api/v1/admin
// Registered BEFORE the "/admin" router below, so this exact path is public and only returns
// published courses/videos. Everything under /admin/... still needs an admin login.
apiRouter.get("/admin", publicRead, catalogCtrl.master);
apiRouter.get("/master", publicRead, catalogCtrl.master); // old name, kept so existing links keep working
apiRouter.get("/categories", publicRead, catalogCtrl.listCategories);
apiRouter.get("/categories/:slug", publicRead, catalogCtrl.getCategory);
apiRouter.get("/videos", publicRead, catalogCtrl.listVideos);
apiRouter.get("/videos/:slug", publicRead, catalogCtrl.getVideo);
apiRouter.get("/site/home", publicRead, siteCtrl.publicHome); // home page featured block

// ---- Media files ----
apiRouter.get("/media/thumbnails/:file", publicRead, mediaCtrl.thumbnail);
apiRouter.get("/media/videos/:id/stream", mediaCtrl.stream); // access checked inside
apiRouter.get("/media/videos/:id/play", mediaCtrl.play); // file or YouTube/Vimeo/Drive embed, access checked inside

// ---- Admin panel API (every route needs an admin session) ----
// Roles: super_admin and admin can do everything; editor can create/edit
// but cannot publish, delete, or manage users.
const admin = Router();
admin.use(requireAuth);
const manager = requireRole("admin", "super_admin"); // one role in use: admin (013/014)

admin.get("/dashboard", adminCtrl.dashboard);

// Website content (home page featured session)
admin.get("/site/home", siteCtrl.adminHome);
admin.put("/site/home", manager, siteCtrl.saveHome);

admin.get("/categories", adminCtrl.listCategories);
admin.get("/categories/options", adminCtrl.categoryOptions);
admin.post("/categories", manager, adminCtrl.createCategory);
admin.put("/categories/:id", manager, adminCtrl.updateCategory);
admin.patch("/categories/:id/status", manager, adminCtrl.setCategoryStatus);
admin.get("/categories/:id/featured", adminCtrl.getCourseFeatured); // course page player
admin.put("/categories/:id/featured", manager, adminCtrl.setCourseFeatured);
admin.delete("/categories/:id", manager, adminCtrl.deleteCategory);

admin.get("/videos", adminCtrl.listVideos);
admin.post("/videos/bulk", manager, adminCtrl.bulkVideos);
admin.get("/videos/:id", adminCtrl.getVideo);
admin.post("/videos", videoUpload, adminCtrl.createVideo);
admin.put("/videos/:id", videoUpload, adminCtrl.updateVideo);
admin.patch("/videos/:id/status", manager, adminCtrl.setVideoStatus);
admin.delete("/videos/:id", manager, adminCtrl.deleteVideo);

admin.get("/users", manager, adminCtrl.listUsers);
admin.get("/users/:id", manager, adminCtrl.getUser);
admin.post("/users", manager, adminCtrl.createUser);
admin.put("/users/:id", manager, adminCtrl.updateUser);

admin.get("/access-requests", manager, adminCtrl.listRequests);
admin.get("/access-requests/pending-count", adminCtrl.pendingRequestCount);
admin.post("/access-requests/bulk", manager, adminCtrl.bulkRequests);
admin.post("/access-requests/:id/approve", manager, adminCtrl.approveRequest);
admin.post("/access-requests/:id/reject", manager, adminCtrl.rejectRequest);

apiRouter.use("/admin", admin);
