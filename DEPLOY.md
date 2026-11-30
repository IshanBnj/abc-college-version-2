# Putting the portal online (a shareable test version)

GitHub Pages can only show static pages, so it cannot run this site (it needs Node.js and MySQL).
The usual setup is: **GitHub keeps the code, Render runs the website, a cloud MySQL database keeps the data.**

## 1. Put the code on GitHub
1. Make an account at github.com and install Git (git-scm.com).
2. github.com -> New repository -> name it `abc-portal` -> choose **Private** -> do not add a README -> Create.
3. In the VS Code terminal (inside the project folder):
   ```
   git config --global user.name "Your Name"
   git config --global user.email "you@example.com"
   git init
   git add .
   git status            <- the list must NOT contain .env or node_modules
   git commit -m "ABC College registration portal"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/abc-portal.git
   git push -u origin main
   ```

## 2. Create a free cloud MySQL database (TiDB Cloud)
1. Sign up at tidbcloud.com and create a **Starter** (free) cluster.
2. Click **Connect** and note: Host, Port (4000), User, Password, Database name (usually `test`).
3. In your local `.env` temporarily set:
   ```
   DB_HOST=<host>
   DB_PORT=4000
   DB_USER=<user>
   DB_PASSWORD=<password>
   DB_NAME=test
   DB_SSL=true
   ```
4. Create the tables and sample data in the cloud database:
   ```
   npm run setup
   npm run seed
   ```
5. Put your `.env` back to your local MySQL values (keep a copy of both).

## 3. Run the website on Render
1. Sign up at render.com with your GitHub account.
2. New + -> **Web Service** -> pick the `abc-portal` repository.
3. Settings: Runtime **Node**, Build command `npm install`, Start command `npm start`, Instance type **Free**.
4. Environment variables (Add):
   `DB_HOST`, `DB_PORT` (4000), `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL` = `true`,
   `JWT_SECRET` = a new long random string, `NODE_ENV` = `production`.
5. Create Web Service. When the log says "Portal running", open the `https://....onrender.com` address and share it.

## 4. Updating later
```
git add .
git commit -m "describe the change"
git push
```
Render redeploys automatically.

## Remember
- The free web service sleeps after about 15 minutes without visitors; the next visit takes up to a minute to wake it.
- This is a test version: payments are simulated and the sample students use the password `Pass@1234`. Do not enter real student data.
- Never upload `.env`. If a secret is ever exposed, change it.
