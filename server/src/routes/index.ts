import { Router } from "express";
import * as adminCtrl from "../controllers/admin.controller.js";
import * as authCtrl from "../controllers/auth.controller.js";
import * as catalogCtrl from "../controllers/catalog.controller.js";
import { health } from "../controllers/health.controller.js";
import * as mediaCtrl from "../controllers/media.controller.js";
import * as memberCtrl from "../controllers/member-auth.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { requireMember } from "../middleware/member-auth.js";
import { authLimiter, loginLimiter } from "../middleware/security.js";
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
apiRouter.get("/categories", catalogCtrl.listCategories);
apiRouter.get("/categories/:slug", catalogCtrl.getCategory);
apiRouter.get("/videos", catalogCtrl.listVideos);
apiRouter.get("/videos/:slug", catalogCtrl.getVideo);

// ---- Media files ----
apiRouter.get("/media/thumbnails/:file", mediaCtrl.thumbnail);
apiRouter.get("/media/videos/:id/stream", mediaCtrl.stream); // access checked inside

// ---- Admin panel API (every route needs an admin session) ----
// Roles: super_admin and admin can do everything; editor can create/edit
// but cannot publish, delete, or manage users.
const admin = Router();
admin.use(requireAuth);
const manager = requireRole("super_admin", "admin");

admin.get("/dashboard", adminCtrl.dashboard);

admin.get("/categories", adminCtrl.listCategories);
admin.get("/categories/options", adminCtrl.categoryOptions);
admin.post("/categories", manager, adminCtrl.createCategory);
admin.put("/categories/:id", manager, adminCtrl.updateCategory);
admin.patch("/categories/:id/status", manager, adminCtrl.setCategoryStatus);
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
admin.post("/access-requests/:id/approve", manager, adminCtrl.approveRequest);
admin.post("/access-requests/:id/reject", manager, adminCtrl.rejectRequest);

apiRouter.use("/admin", admin);
