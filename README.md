<div align="center">

# Udaan — Beyond Ambition

**Members-only video learning platform with an admin panel and a REST API**

Next.js 16 · React 19 · Tailwind CSS v4 · Express 5 · TypeScript · MySQL / MariaDB

</div>

---

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Database and migrations](#database-and-migrations)
- [Scripts](#scripts)
- [Admin account](#admin-account)
- [Importing content and members](#importing-content-and-members)
- [How video access works](#how-video-access-works)
- [API](#api)
- [Security](#security)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)

---

## Overview

Udaan is a video library for members. Content is organised in **courses**. Members log in and watch the courses (or single videos) they have access to, and can ask for access to more. A single **admin** runs everything from the admin panel: courses, videos, members, access requests and the home page.

The repository holds two apps that run side by side:

| Part | Folder | URL (one port: `npm run dev`) |
| --- | --- | --- |
| Website and admin panel (Next.js) | `/` | `http://localhost:3000` and `/admin` |
| REST API (Express) | `/server` | `http://localhost:3000/api/v1` |

`npm run dev` / `npm start` run both parts behind one port; the API's own port stays internal.

## Features

### Member website
- Login with a username, email or **legacy member ID** (members imported from the old platform keep their passwords).
- Video library at `/videos` with a featured player, course pills in the admin's display order, search and server-side pagination.
- Course pages at `/videos/<course>` that use the same layout, with a featured video chosen per course.
- Player for uploaded files and links (YouTube, Vimeo, Google Drive, direct MP4). It includes:
  - clickable chapters, or automatic "Jump to" markers;
  - an About section and "Up next" from the same course;
  - fullscreen on mobile.
- "Request access" for locked courses, and a member menu with course search.
- Legal pages: privacy policy, terms and disclaimer. The footer has a map.

### Admin panel (`/admin`)
- **Dashboard** with key numbers and recent activity (audit log).
- **Courses:** create, edit, display order, Active/Inactive status, a banner text per course, and a picker for the course page video.
- **Videos:** upload a file or paste a link, add chapters, draft or publish, filter by course with a searchable course picker.
- **Users and access:** create members, give access to a course or a single video, set an expiry date.
- **Requests:** approve or reject members' access requests.
- **Home page:** featured video (open to every logged-in member) and the texts on the home page.
- **Account:** edit profile (name, email, username) and change password.
- Responsive layout: data tables that fit the screen on desktop, cards on mobile.

### API and tooling
- Versioned REST API (`/api/v1`) with zod validation and a uniform JSON response format.
- SQL migrations with tracking (`schema_migrations`).
- Command-line tools:
  - legacy member import;
  - bulk YouTube playlist import;
  - demo data cleanup;
  - admin password reset.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    M[Member website<br/>/videos]
    A[Admin panel<br/>/admin]
  end
  subgraph Next["Next.js 16 (port 3000)"]
    SC[Server components<br/>lib/udaan-data.ts]
    CC[Client components<br/>lib/api.ts]
  end
  subgraph API["Express API (port 5000)"]
    R[routes] --> C[controllers] --> S[services] --> RP[repositories]
    MW[auth · rate limit · helmet · CORS] --- R
  end
  DB[(MySQL / MariaDB<br/>udaan_admin_local)]
  FS[[server/uploads<br/>videos · thumbnails]]
  YT[(YouTube / Drive / Vimeo<br/>linked videos)]

  M --> SC
  M --> CC
  A --> CC
  SC -- public catalogue --> R
  CC -- cookies (JWT) --> R
  RP --> DB
  S --> FS
  M -. embed .-> YT
```

- **Admins** and **members** use separate sessions. Each session is a short-lived JWT access token plus a refresh token, both in httpOnly cookies.
- Uploaded videos and thumbnails are stored on disk in `server/uploads`. Linked videos are embedded from their provider.
- The API checks access before it hands out a video stream or embed URL.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router, Cache Components), React 19, Tailwind CSS v4, TypeScript |
| Backend | Node.js, Express 5, TypeScript (`tsx` in development) |
| Validation | zod |
| Database | MySQL 8 / MariaDB 10.4+ (XAMPP works) with `mysql2` |
| Auth | bcrypt, JWT, httpOnly cookies |
| Uploads | multer (local disk storage) |
| Security | helmet, CORS allow-list, express-rate-limit |

## Project structure

```text
.
├── app/                      # Next.js routes
│   ├── admin/                #   /admin login + (panel) pages
│   ├── videos/               #   /videos and /videos/[category]
│   ├── login/                #   member login
│   └── privacy-policy/ terms/ disclaimer/
├── components/
│   ├── admin/                # admin panel UI (views, dialogs, shared ui.tsx)
│   ├── videos/               # player, course pills, video grid
│   ├── site/                 # header, footer, icons
│   ├── auth/                 # login forms and layout
│   └── legal/                # legal page layout
├── lib/                      # API client, data fetching, helpers
├── types/                    # shared TypeScript types
└── server/                   # Express API
    ├── database/             # numbered SQL migrations (001 … 014)
    ├── src/
    │   ├── config/           # env (zod-validated) and DB pool
    │   ├── routes/           # all routes (index.ts)
    │   ├── controllers/      # HTTP layer
    │   ├── services/         # business rules
    │   ├── repositories/     # SQL
    │   ├── middleware/       # auth, errors, security, uploads
    │   ├── validators/       # zod schemas
    │   ├── storage/          # file storage helpers
    │   ├── utils/
    │   └── scripts/          # CLI tools (migrate, import, admin password …)
    └── uploads/              # uploaded videos and thumbnails (not in git)
```

One of everything for the whole system: `package.json`, `node_modules`, `tsconfig.json`, `.env` (from `.env.example`).

## Getting started

### Prerequisites

- **Node.js 20.9 or newer** (22 LTS recommended).
- **MySQL 8 or MariaDB 10.4+.** XAMPP is fine; check which port its MySQL uses (3306 by default).
- Git.

### 1. Clone and install

```bash
git clone https://github.com/Ishak-Gauri/udaam-platform.git
cd udaam-platform

npm install            # ONE install for everything (website + API)
```

### 2. Configure

```bash
cp .env.example .env          # Windows: Copy-Item .env.example .env — then edit the values
```

At a minimum, set `DB_*` and `JWT_ACCESS_SECRET` in `.env`. To generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Create the database and tables

Create an empty database (for example `udaan_admin_local`) in phpMyAdmin or with the MySQL CLI. Then run the migrations:

```bash
npm run db:migrate
```

### 4. Create the admin

```bash
npm run create-admin
```

### 5. Run

```bash
npm run dev        # everything on http://localhost:3000 — website, /admin and /api
```

| URL | What |
| --- | --- |
| http://localhost:3000/videos | Member website |
| http://localhost:3000/admin | Admin panel |
| http://localhost:3000/api/v1/health | API health check (should report `"database": "connected"`) |

## Environment variables

One file for everything: **`.env`** in the project folder (copy `.env.example`). Next.js reads it for the website and the API loads it itself. Do not set `NODE_ENV` there — `npm run dev` / `npm start` set it.

| Variable | Example | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3000/api/v1` | API URL — same address as the website, plus `/api/v1` |
| `CLIENT_ORIGIN` | `http://localhost:3000` | The website address (only this site may use the API) |
| `API_PUBLIC_URL` | `http://localhost:3000` | The website address, used in video and thumbnail links |
| `DB_HOST` / `DB_PORT` | `127.0.0.1` / `3306` | Database server |
| `DB_NAME` | `udaan_admin_local` | Database name |
| `DB_USER` / `DB_PASSWORD` | — | Database login |
| `DB_SSL` | `off` | `no-verify` for a remote cPanel MySQL |
| `LEGACY_DB_NAME` | `udaan_udaan` | Old platform database (members import) |
| `JWT_ACCESS_SECRET` | 96 hex characters | Secret that signs the login tokens; at least 32 characters |
| `ACCESS_TOKEN_TTL_MIN` / `REFRESH_TOKEN_TTL_DAYS` | `15` / `7` | Login token lifetimes |
| `UPLOAD_DIR` | `uploads` | Upload folder, inside `server/` |
| `MAX_VIDEO_MB` / `MAX_IMAGE_MB` | `1024` / `5` | Upload size limits |
| `WEB_PORT` | `4045` | Optional: the one port (default 3000 in dev, 4045 in production) |
| `YOUTUBE_API_KEY` | — | Optional; only for `videos:import` |

> **Never commit `.env`.** `.gitignore` already keeps `.env*` (except `.env.example`), `node_modules`, `.next` and `server/uploads` out of git.

## Database and migrations

Migrations are plain SQL files in `server/database`, applied in number order by `src/scripts/migrate.ts`. Applied files are recorded in `schema_migrations`, so running the script again only applies new files. `002_seed.sql` (demo data) and `003_app_user.sql` are skipped unless you pass `--with-sample-data`.

| Group | Tables |
| --- | --- |
| Admin | `roles`, `admins`, `refresh_tokens`, `password_reset_tokens`, `audit_logs` |
| Content | `categories` (courses), `videos`, `video_chapters`, `site_settings` |
| Members | `users`, `user_category_access`, `user_video_access`, `access_requests`, `member_refresh_tokens` |

There is a single admin role, `admin` (migrations 013 and 014).

## Scripts

Everything runs from the project folder — there is one `package.json` and one `node_modules`.
Settings come from the one `.env` file.

| Command | Description |
| --- | --- |
| `npm run dev` | Website + admin panel + API in development, all on http://localhost:3000 |
| `npm run build` | Production build (the API runs from its TypeScript source, nothing extra to build) |
| `npm start` | Run everything in production on ONE port (`WEB_PORT`, default 4045) |
| `npm run typecheck` | TypeScript check of the website and the API |
| `npm run db:check` | Test the DB connection; list tables and row counts |
| `npm run db:migrate` | Apply new SQL migrations |
| `npm run create-admin` | Create the admin account |
| `npm run admin:password` | Set a new admin password from the server terminal |
| `npm run legacy:inspect` / `legacy:dry-run` / `legacy:import` | Import members from the old platform database |
| `npm run videos:import` | Bulk import YouTube playlists into courses |
| `npm run demo:clean` | Remove demo data |

> **Extra options:** pass them without dashes after `--`, for example `npm run videos:import -- preview` (npm 12 can reject `--flags`).

## Admin account

- There is **one admin account** (role `admin`). Everyone else is a website member.
- **Change password:** avatar menu → *Change password*. Every session is logged out afterwards.
- **Edit profile:** avatar menu → *Edit profile* (name, email, username). Changing the username or email asks for the current password.
- **Forgot password:** there is no email reset. Whoever runs the server sets a new password:

  ```bash
  npm run admin:password
  ```

## Importing content and members

### Members from the old platform

```bash
npm run legacy:inspect     # look at the old database
npm run legacy:dry-run     # show what would change, write nothing
npm run legacy:import      # import
```

- Members are copied from the old `members` table into `users`.
- Plain-text passwords are **never stored**. Only a hash is kept, and it is upgraded to bcrypt the first time the member logs in.
- Members can log in with their old ID, their old username or their email.

### YouTube playlists

1. Set `YOUTUBE_API_KEY` in `.env`.
2. Create a CSV file, one line per playlist or channel:

   ```csv
   course,source
   Network Marketing Basics,https://www.youtube.com/playlist?list=PLAYLIST_ID
   ```
3. Run:

```bash
npm run videos:import -- map=courses.csv create-courses preview   # check first
npm run videos:import -- map=courses.csv create-courses           # import
```

Make sure you have the rights to use third-party content before you publish it in a paid course.

## How video access works

A member may play a video when the member is **active**, the video is **published**, and at least one of these is true:

1. The video is the **home page featured video** (open to every logged-in member).
2. The member has access to the video's **course** (`user_category_access`, not expired).
3. The member has access to that **single video** (`user_video_access`).

The API enforces these rules in `GET /media/videos/:id/play` and in the stream endpoint. The website only hides or shows the lock icon to match them.

## API

- Base URL: `/api/v1`
- Every response uses the same shape: `{ "success": true, "data": …, "meta": { "pagination": … } }`
- Endpoint groups:
  - public catalogue: `/categories`, `/videos`, `/site/home`;
  - member: `/member-auth/*`, `/member/*`, `/media/*`;
  - admin: `/auth/*`, `/admin/*`.
- The API is part of this one system: only this website uses it (CORS allows only `CLIENT_ORIGIN`).

> The `/admin/*` endpoints are for the Udaan admin only. Never share admin credentials.

## Security

- **Passwords and secrets:**
  - passwords are hashed with bcrypt;
  - refresh tokens are stored as hashes and rotated;
  - secrets are read from `.env` and checked with zod at startup.
- **Sessions:** httpOnly, `SameSite=Strict` cookies; separate sessions for admins and members.
- **HTTP protection:** helmet headers, a CORS allow-list, and rate limits on login and other sensitive routes.
- **Input checks:** every request body and query string is validated with zod. Uploads are checked for type and size.
- **Audit log:** admin actions are recorded in `audit_logs` and shown on the Dashboard.
- **Least privilege:** in production, use a restricted database user (`database/003_app_user.sql`) instead of `root`.

## Deployment

On a VPS: **PM2** runs the whole system as one process on port 4045, **Nginx** in front with TLS from Certbot.

**First time**

```bash
mkdir -p /home/dev/devacademy.udaan.global && cd /home/dev/devacademy.udaan.global
git clone https://github.com/Ishak-Gauri/udaam-platform.git .
cp .env.example .env && nano .env          # real domain, database, JWT secret
npm install --legacy-peer-deps
npm run build
pm2 start "npm start" --name devacademy.udaan.global && pm2 save
```

Nginx (`/etc/nginx/conf.d/devacademy.udaan.global.conf`): one `location /` with `proxy_pass http://127.0.0.1:4045;`, the usual `Host` / `X-Forwarded-*` headers, `client_max_body_size 1100M;` and `proxy_buffering off;`. Then `sudo nginx -t && sudo systemctl restart nginx` and `sudo certbot --nginx -d devacademy.udaan.global`.

**Updates**

```bash
cd /home/dev/devacademy.udaan.global
git pull
npm install --legacy-peer-deps
npm run build
npm run db:migrate
pm2 restart devacademy.udaan.global
```

- Change `NEXT_PUBLIC_API_URL` → rebuild (it is built into the website).
- Back up the database and the `server/uploads` folder regularly.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Website shows *"Can't reach the video server"* | The API part did not start — look for `[api]` errors in the `npm run dev` output, and check `NEXT_PUBLIC_API_URL`. |
| API exits with an env error | A required value in `.env` is missing or too short (for example `JWT_ACCESS_SECRET`). |
| `ECONNREFUSED` to the database | MySQL is not running, or `DB_PORT` is wrong (XAMPP is often on 3306 or 3307). |
| Login works but requests return 401 | `CLIENT_ORIGIN` must match the exact website URL, including the port. |
| New migration not applied | Run `npm run db:migrate`. |
| Admin password forgotten | Run `npm run admin:password`. |

---

<div align="center">

© Udaan — Beyond Ambition. All rights reserved. Private repository; not licensed for public use.

</div>
