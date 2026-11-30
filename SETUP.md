# ABC College Registration Portal: setup with VS Code and MySQL

## 1. Install (once)
1. **Node.js LTS** (v18 or newer): https://nodejs.org . Check with `node -v`.
2. **MySQL Community Server 8** and **MySQL Workbench**: https://dev.mysql.com/downloads/ . Remember the `root` password you set.
3. **VS Code**: https://code.visualstudio.com

## 2. Open the project
VS Code -> File -> Open Folder -> choose `vct-portal-app`. Open the terminal: Terminal -> New Terminal.

## 3. Install the packages
```
npm install
```

## 4. Create the database
Terminal (Windows: use Command Prompt or the MySQL 8.0 Command Line Client if `mysql` is not found):
```
mysql -u root -p < schema.sql
```
Or in MySQL Workbench: File -> Open SQL Script -> `schema.sql` -> click the lightning button.

## 5. Settings file
1. Copy `.env.example` to a new file named `.env`.
2. Fill it in:
   - `DB_PASSWORD` = your MySQL root password
   - `JWT_SECRET` = run `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and paste the result
   - `ADMIN_PASSWORD` = a strong password of your own for the admin login
3. Never share `.env`. It is already in `.gitignore`.

## 6. Add the sample data
```
npm run seed
```
This creates 3 departments with every paper, the admin account, 5 sample students (CS101 to CS105, password `Pass@1234`), the registrations and the notices.
To wipe and start again: `npm run seed -- --reset`

## 7. Run
```
npm start
```
Open http://localhost:3000

| Who | Login |
|---|---|
| Student | `CS101` to `CS105`, password `Pass@1234` |
| New student | "New Student" tab on the home page |
| Admin | `admin` and the `ADMIN_PASSWORD` from `.env` |

While developing, `npm run dev` restarts the server whenever you save a file.

## Troubleshooting
- **ECONNREFUSED or Access denied**: MySQL is not running, or `DB_PASSWORD` in `.env` is wrong.
- **Set JWT_SECRET**: `.env` is missing or `JWT_SECRET` is shorter than 32 characters.
- **Port in use**: change `PORT` in `.env`.
- **Database already has data** when seeding: use `npm run seed -- --reset`.

## What is secured
- Passwords are stored only as bcrypt hashes (cost 12). Rules for new students: 8+ characters with a letter and a number.
- Login uses an httpOnly, SameSite=Strict cookie holding a signed token that expires in 2 hours. Cookies are marked Secure when `NODE_ENV=production`.
- 5 wrong passwords lock an account for 15 minutes. Login and sign-up are also rate limited per device.
- All database queries are parameterised. Every input is validated on the server.
- The server calculates every fee itself, so a changed browser request cannot lower the amount.
- Uploads are limited to 1 MB and PDF, PNG, JPG, GIF or WEBP. The real file content is checked, and SVG is refused.
- Admin and student routes are separate. A student cannot call an admin route.
- Notices are deleted from the database automatically after their "remove after" date. Fee notices expire when their registration window ends.
- For a real college deployment, serve it over HTTPS, set `NODE_ENV=production`, and use a MySQL user that is not `root`.
