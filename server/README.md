# Udaan Admin API (Express + MySQL)

Runs on `http://localhost:5000/api/v1` next to the Next.js site on `http://localhost:3000`.

## Setup (XAMPP)

1. Start **Apache** and **MySQL** in the XAMPP Control Panel.
2. The database `udaan_admin_local` must already exist.
3. In phpMyAdmin, select `udaan_admin_local` → **Import**, and import in this order:
   - `database/001_schema.sql` (tables)
   - `database/002_seed.sql` (roles, 4 categories, 12 videos)
   - `database/003_app_user.sql` (restricted app user — edit the password first)
   - `database/004_users_access.sql` (website users + course access)
   - `database/005_colors_video_access.sql` (course colours, single-video access, indexes)
   - `database/006_access_requests.sql` (users' access requests)
4. In this folder:

   ```powershell
   npm install express mysql2 zod bcryptjs jsonwebtoken cookie-parser cors helmet express-rate-limit multer
   npm install -D typescript tsx @types/node @types/express @types/cookie-parser @types/cors @types/jsonwebtoken @types/multer
   Copy-Item .env.example .env   # then edit DB_PASSWORD and JWT_ACCESS_SECRET
   npm run db:check              # confirms the connection and tables
   npm run create-admin          # creates your first login
   npm run dev
   ```

5. Open `http://localhost:5000/api/v1/health` → should show `"database": "connected"`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start API with auto-reload |
| `npm run db:check` | Test DB connection, list tables and row counts |
| `npm run create-admin` | Create an admin account (password is bcrypt-hashed) |
| `npm run typecheck` | TypeScript check |
| `npm run build` / `npm start` | Production build and run |

## How it fits together

- **Admins** log in at `/admin/login` → admin panel at `/admin` (courses, videos, users & access).
- **Website users** are created by an admin, log in at `/login`, and can play videos only in the courses
  (categories) they were given. Access can have an expiry date.
- **Uploads** go to `server/uploads/videos` and `server/uploads/thumbnails` (relative to where the API runs;
  change with `UPLOAD_DIR` in `.env`) with random file names.
  MySQL stores only the path. Thumbnails are public; videos stream through `/media/videos/:id/stream`,
  which checks the admin session or the user's course access on every request.
- Roles: `super_admin` and `admin` can do everything; `editor` can upload/edit but not publish, delete
  or manage users.

## Endpoints

| Area | Endpoints |
| --- | --- |
| Health | `GET /health` |
| Admin auth | `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `GET /auth/me` |
| Member auth | `POST /member-auth/login`, `/member-auth/refresh`, `/member-auth/logout`, `GET /member-auth/me` |
| Public catalogue | `GET /categories`, `/categories/:slug`, `/videos?category=&search=&page=&limit=`, `/videos/:slug` |
| Media | `GET /media/thumbnails/:file`, `GET /media/videos/:id/stream` (protected) |
| Admin: dashboard | `GET /admin/dashboard` |
| Admin: courses | `GET/POST /admin/categories`, `PUT/DELETE /admin/categories/:id`, `PATCH /admin/categories/:id/status` |
| Admin: videos | `GET/POST /admin/videos` (multipart), `GET/PUT/DELETE /admin/videos/:id`, `PATCH /admin/videos/:id/status` |
| Admin: users | `GET/POST /admin/users`, `GET/PUT /admin/users/:id` (course + single-video access) |
| Admin: bulk | `POST /admin/videos/bulk` `{ ids, action: publish\|unpublish\|delete }` |
| Access requests (user) | `POST /member/access-requests` `{ scope: video\|course, videoId, message }`, `GET /member/access-requests` |
| Access requests (admin) | `GET /admin/access-requests?status=pending`, `GET /admin/access-requests/pending-count`, `POST /admin/access-requests/:id/approve` `{ grant, expiresAt, note }`, `POST /admin/access-requests/:id/reject` `{ note }` |

Responses: `{ success: true, data, meta? }` or `{ success: false, error: { code, message, fields? } }`.

Postman: import `udaan-api.postman_collection.json`.

## Not done yet

- Managing admin accounts from the panel (use `npm run create-admin` for now).
- Moving uploads to S3 (only `src/storage/storage.ts` needs to change).
- Sending password-reset emails (needs SMTP details). In development the link is printed in the API terminal.
