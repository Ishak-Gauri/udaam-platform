# Udaan API — integration guide

This is the API behind the Udaan admin panel and video library. Share this file together with
`udaan-api.postman_collection.json` with any developer or website that needs Udaan's courses and videos.

- **Base URL (local):** `http://localhost:5000/api/v1`
- **Base URL (production):** `https://api.<your-domain>/api/v1` (see "Deploying" below)
- **Format:** JSON. Every response is either
  `{ "success": true, "data": …, "meta": { "pagination": … } }` or
  `{ "success": false, "error": { "code": "…", "message": "…", "fields": [ { "path", "message" } ] } }`
- **Pagination:** list endpoints take `page` (from 1) and `limit` (max 100) and return
  `meta.pagination = { page, limit, total, totalPages }`.

---

## 1. What a partner can use

| Level | Who | Endpoints | Auth |
| --- | --- | --- | --- |
| **Public catalogue** | Any website / app (server or browser) | `GET /admin` (all-in-one), `GET /categories`, `/categories/:slug`, `/videos`, `/videos/:slug`, `/media/thumbnails/:file` | None |
| **Website users (members)** | People with a Udaan login | `/member-auth/*`, `/member/access-requests`, `/media/videos/:id/stream` | Login cookie |
| **Admin** | Udaan staff only | `/auth/*`, `/admin/*` | Admin login cookie |

Give partners the **public catalogue** and (if their site lets users log in) the **member** endpoints.
Never share admin accounts; create them only with `npm run create-admin`.

---

## 2. Public catalogue (no login)

### `GET /admin` — everything in one call (recommended for website integrations)
`GET /admin?videosPerCategory=12&coursesPage=1&coursesPerPage=20` · optional `&category=education` for one course.

- `videosPerCategory` 0–50 (default 12), `coursesPerPage` 1–100 (default 20). `navigation` always lists **all** courses;
  `categories` holds the current page of courses with their videos; next page: `coursesPage=2` (see `coursesPagination`).

Public, no login: returns only published videos of active courses. (`/master` is an older alias of the same feed.)
Note: only this exact path is public — every `/admin/...` path below it is the login-protected admin panel API.

```json
{
  "success": true,
  "data": {
    "generatedAt": "2026-12-10T11:05:00.000Z",
    "totals": { "categories": 4, "videos": 12 },
    "coursesPagination": { "page": 1, "limit": 20, "total": 4, "totalPages": 1 },
    "navigation": [ { "name": "Education", "slug": "education", "color": "#2563EB", "videoCount": 3 } ],
    "categories": [
      {
        "id": 1, "name": "Education", "slug": "education", "color": "#2563EB", "description": "…",
        "hero": { "titleLines": ["Build a career that", "grows with you."], "blurb": "…", "level": "…", "featuredVideoSlug": "…" },
        "isActive": true, "videoCount": 3,
        "videos": [ { "id": 1, "title": "…", "slug": "…", "topic": "…", "durationSec": 1080,
                      "thumbnailUrl": "…", "videoUrl": "…", "category": { "id": 1, "slug": "education", "name": "Education", "color": "#2563EB" } } ],
        "moreVideosUrl": null
      }
    ],
    "endpoints": { "categories": "…/categories", "category": "…/categories/{slug}", "videos": "…/videos?category={slug}&page={page}&limit={limit}&search={text}", "video": "…/videos/{slug}" }
  }
}
```

- `navigation` → build the navbar "Videos ▾" dropdown.
- `categories[].videos` → category-wise sections (first N videos each).
- `moreVideosUrl` → next page of that course when it has more than N videos (`null` otherwise).
- Cached for 60 seconds by browsers/CDNs. Any website may call it, also from browser JavaScript (CORS open).
- Ready-made PHP example: `udaan-master-example.php`.

### `GET /categories`
Active courses, in display order.

```json
{
  "success": true,
  "data": [
    {
      "id": 1, "name": "Education", "slug": "education", "color": "#2563EB",
      "description": "Career and workplace skills",
      "hero": { "titleLines": ["Build a career that", "grows with you."], "blurb": "…",
                "level": "Beginner friendly", "featuredVideoSlug": "build-a-career-that-grows-with-you" },
      "isActive": true, "videoCount": 3
    }
  ]
}
```

### `GET /categories/:slug`
One course. `404` if it doesn't exist or is hidden.

### `GET /videos?category=&search=&page=1&limit=12`
Published videos. `category` = course slug, `search` matches title and topic.

```json
{
  "success": true,
  "data": [
    {
      "id": 1, "title": "Build a career that grows with you", "slug": "build-a-career-that-grows-with-you",
      "description": null, "topic": "Career skills", "durationSec": 1080,
      "videoUrl": "http://localhost:5000/api/v1/media/videos/1/stream",
      "thumbnailUrl": "http://localhost:5000/api/v1/media/thumbnails/mj1k2x-….jpg",
      "status": "published", "publishedAt": "2026-12-10T08:00:00.000Z",
      "category": { "id": 1, "slug": "education", "name": "Education", "color": "#2563EB" }
    }
  ],
  "meta": { "pagination": { "page": 1, "limit": 12, "total": 3, "totalPages": 1 } }
}
```

`videoUrl` is `null` until a file is uploaded. **Playing it requires a logged-in member with access** (section 3).

### `GET /videos/:slug`
One video plus `chapters: [{ "title": "Getting started", "start": 0 }]` (start in seconds).

### `GET /media/thumbnails/:file`
Thumbnail image (public, cached 7 days). Use the `thumbnailUrl` from the video as-is.

**Example (any language):**
```bash
curl "http://localhost:5000/api/v1/videos?category=education&limit=12"
```
```js
const res = await fetch("http://localhost:5000/api/v1/videos?category=education");
const { data: videos, meta } = await res.json();
```
```php
$json = json_decode(file_get_contents('http://localhost:5000/api/v1/categories'), true);
foreach ($json['data'] as $c) echo htmlspecialchars($c['name']);
```

---

## 3. Website users (members)

Users are created by Udaan admins (`/admin/users`), who also choose which courses / single videos each
user may watch. Partners don't create users.

Login uses **secure, HTTP-only cookies** set by the API. That means:

- Calls must be made **from the browser** with `credentials: "include"` (fetch) or `withCredentials = true`.
- The partner site's origin (e.g. `https://www.partner.com`) must be added to `CLIENT_ORIGIN` in the API's
  `.env`, otherwise the browser blocks the request (CORS).
- The partner site and the API must be on the **same parent domain** in production
  (e.g. `www.udaanlearn.com` and `api.udaanlearn.com`), because the cookies are `SameSite=Strict`.
  A site on a completely different domain can still use the public catalogue (section 2), but needs
  token-based login added to the API before its users can log in — ask the Udaan team.

### `POST /member-auth/login`
```json
{ "username": "testuser", "password": "Test@12345" }
```
`username` may also be the email. Sets the cookies and returns:
```json
{ "success": true, "data": { "user": {
  "id": 1, "name": "Test User", "username": "testuser", "email": "test@udaan.com", "status": "active",
  "courses": [ { "categoryId": 1, "name": "Education", "slug": "education", "color": "#2563EB", "expiresAt": null, "active": true } ],
  "videos":  [ { "videoId": 5, "title": "…", "categoryId": 2, "expiresAt": "2027-01-31T18:29:59.000Z", "active": true } ]
} } }
```
Errors: `401` wrong username/password, `403` account inactive, `429` too many attempts (10 failed / 15 min).

### `GET /member-auth/me`
The logged-in user (same shape as above). `401` if not logged in or the 15-minute access cookie expired.

### `POST /member-auth/refresh`
Call after a `401` to get a fresh access cookie (the refresh cookie lasts 7 days), then retry.

### `POST /member-auth/logout`
Ends the session and clears the cookies.

### Can this user watch this video?
True when **either**
- `user.courses` has an entry with `categoryId === video.category.id` and `active === true`, **or**
- `user.videos` has an entry with `videoId === video.id` and `active === true`.

The API enforces the same rule when streaming, so this check is only for showing the right UI.

### Playing a video
```html
<video src="https://api.udaanlearn.com/api/v1/media/videos/1/stream" controls></video>
```
The browser sends the login cookie automatically. Responses: `200/206` stream (seeking supported),
`401` not logged in, `403` no access, `404` not found / not published.

### `POST /member/access-requests`
Ask for access to a locked video (or its whole course). Shows up for admins under **Access requests**.
```json
{ "scope": "video", "videoId": 7, "message": "I'm in the March batch" }
```
`scope` is `"video"` or `"course"`. Errors: `409` already has access / already requested.

### `GET /member/access-requests`
The user's own requests with `status`: `pending`, `approved` or `rejected`.

**Browser example:**
```js
const API = "https://api.udaanlearn.com/api/v1";
const call = (path, opts = {}) =>
  fetch(API + path, { credentials: "include", headers: { "Content-Type": "application/json" }, ...opts })
    .then(async (r) => ({ ok: r.ok, status: r.status, body: await r.json() }));

await call("/member-auth/login", { method: "POST", body: JSON.stringify({ username, password }) });

let me = await call("/member-auth/me");
if (me.status === 401) { await call("/member-auth/refresh", { method: "POST" }); me = await call("/member-auth/me"); }
```

---

## 4. Admin API (Udaan staff only)

All under `/admin`, after `POST /auth/login` with an admin account. Roles: `super_admin` and `admin` can do
everything; `editor` can upload/edit videos but not publish, delete or manage users.

| Area | Endpoints |
| --- | --- |
| Dashboard | `GET /admin/dashboard` |
| Courses | `GET /admin/categories?search=&page=&limit=`, `GET /admin/categories/options`, `POST /admin/categories`, `PUT /admin/categories/:id`, `PATCH /admin/categories/:id/status`, `DELETE /admin/categories/:id` |
| Videos | `GET /admin/videos?search=&categoryId=&status=&sort=newest\|oldest\|title\|duration&page=&limit=`, `GET /admin/videos/:id`, `POST /admin/videos` (multipart), `PUT /admin/videos/:id` (multipart), `PATCH /admin/videos/:id/status`, `DELETE /admin/videos/:id`, `POST /admin/videos/bulk` |
| Users & access | `GET /admin/users`, `GET /admin/users/:id`, `POST /admin/users`, `PUT /admin/users/:id` |
| Access requests | `GET /admin/access-requests?status=pending`, `GET /admin/access-requests/pending-count`, `POST /admin/access-requests/:id/approve`, `POST /admin/access-requests/:id/reject` |

**Video upload** (`multipart/form-data`): text fields `categoryId`, `title`, `slug`, `topic`, `description`,
`durationSec`, `status` (`draft`/`published`), `chapters` (JSON string), and files `video`
(MP4/WebM/MOV, up to `MAX_VIDEO_MB`) and `thumbnail` (JPG/PNG/WebP, up to `MAX_IMAGE_MB`).

---

## 5. Where uploaded files are stored

| What | Where |
| --- | --- |
| Video files | `server/uploads/videos/` (random names like `mj1k2x-8f3a….mp4`) |
| Thumbnails | `server/uploads/thumbnails/` |
| In MySQL | only the path, e.g. `videos.video_path = "videos/mj1k2x-8f3a….mp4"`, plus size and type |

The folder is set by `UPLOAD_DIR` in `server/.env` (relative to the `server` folder, or an absolute path such as
`/var/www/udaan-uploads`). Back this folder up together with the database. Moving to S3 later only changes
`src/storage/storage.ts`.

---

## 6. Deploying so others can use it (VPS with PM2 + Nginx)

1. Copy the `server` folder to the VPS, run `npm ci && npm run build`.
2. Create the MySQL database and import `database/001…006` in order. Use a restricted DB user (`003_app_user.sql`).
3. `server/.env` for production:
   ```
   NODE_ENV=production
   PORT=5000
   CLIENT_ORIGIN=https://www.udaanlearn.com,https://admin.udaanlearn.com
   API_PUBLIC_URL=https://api.udaanlearn.com
   UPLOAD_DIR=/var/www/udaan-uploads
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_NAME=udaan_admin_local
   DB_USER=udaan_app
   DB_PASSWORD=…
   JWT_ACCESS_SECRET=…(new 96-character random value)…
   ```
4. Start: `pm2 start dist/server.js --name udaan-api --node-args="--env-file=.env" && pm2 save`
5. Nginx site for `api.udaanlearn.com`:
   ```nginx
   server {
     server_name api.udaanlearn.com;
     client_max_body_size 1100M;          # allow large video uploads
     location / {
       proxy_pass http://127.0.0.1:5000;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_request_buffering off;       # stream uploads instead of buffering them
       proxy_read_timeout 600s;
     }
   }
   ```
   then `sudo certbot --nginx -d api.udaanlearn.com`.
6. Check `https://api.udaanlearn.com/api/v1/health` → `"database": "connected"`.
7. To let a new partner site's users log in, add its origin to `CLIENT_ORIGIN` and `pm2 restart udaan-api`.

---

## 7. Checklist to hand over

- [ ] This file (`API.md`) and `udaan-api.postman_collection.json`
- [ ] The production base URL
- [ ] Their site's origin added to `CLIENT_ORIGIN` (only if their users will log in)
- [ ] A test user (create one under `/admin/users`) with access to one course
- [ ] Contact for access questions — admins approve requests under `/admin/requests`
