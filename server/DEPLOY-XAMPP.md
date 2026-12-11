# Udaan on another XAMPP server (real data only, no demo data)

Run everything in PowerShell on the **other** server. Replace values in `< >`.

## 0. What you need there
- XAMPP with MySQL/MariaDB running, Node.js 20+ and Git.
- The old database already imported (e.g. `udaan_udaan`).

## 1. Find the MySQL port and the old database
```powershell
netstat -ano | findstr LISTENING | findstr ":3306 :3307"
C:\xampp\mysql\bin\mysql.exe -h 127.0.0.1 -P <PORT> -u root -p -e "SHOW DATABASES;"
```

## 2. Get the code
```powershell
cd C:\
git clone <your-repo-url> udaan_admin_page
cd C:\udaan_admin_page ; npm install
cd server ; npm install
```

## 3. Database + login for the app
```powershell
C:\xampp\mysql\bin\mysql.exe -h 127.0.0.1 -P <PORT> -u root -p -e "CREATE DATABASE IF NOT EXISTS udaan_admin CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER IF NOT EXISTS 'udaan_app'@'localhost' IDENTIFIED BY '<STRONG_PASSWORD>'; GRANT SELECT, INSERT, UPDATE, DELETE ON udaan_admin.* TO 'udaan_app'@'localhost'; GRANT SELECT ON udaan_udaan.* TO 'udaan_app'@'localhost'; FLUSH PRIVILEGES;"
```

## 4. server\.env
Copy `server\.env.example` to `server\.env` and set at least:
```
DB_HOST=127.0.0.1
DB_PORT=<PORT>
DB_NAME=udaan_admin
DB_USER=udaan_app
DB_PASSWORD=<STRONG_PASSWORD>
LEGACY_DB_NAME=udaan_udaan
JWT_ACCESS_SECRET=<64+ random characters>
CLIENT_ORIGIN=http://<server-ip-or-domain>:3000
API_PUBLIC_URL=http://<server-ip-or-domain>:5000
```
Random secret: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

Website: create `C:\udaan_admin_page\.env.local` with
```
NEXT_PUBLIC_API_URL=http://<server-ip-or-domain>:5000/api/v1
```

## 5. Tables (no demo data)
```powershell
cd C:\udaan_admin_page\server
npm run db:migrate -- --user=root --password=<ROOT_PASSWORD_OR_EMPTY> --status
npm run db:migrate -- --user=root --password=<ROOT_PASSWORD_OR_EMPTY>
npm run db:check
```

## 6. First admin
```powershell
npm run create-admin
```

## 7. Old members, packages and access
```powershell
npm run legacy:inspect
npm run legacy:dry-run
npm run legacy:import
```

## 8. Run
```powershell
# API
cd C:\udaan_admin_page\server ; npm run build ; npm start
# Website (second window)
cd C:\udaan_admin_page ; npm run build ; npm start
```
Optional, keeps both running after logout: `npm i -g pm2` then `pm2 start npm --name udaan-api -- start` (in server) and `pm2 start npm --name udaan-web -- start` (in the root), `pm2 save`.

## Later updates
`git pull` → `npm install` (root and server) → `npm run db:migrate -- --user=root --password=…` → build → restart.
New SQL files are applied once; old ones are skipped automatically.
