// Creates the tables inside the database named in .env (use this for a cloud database where you cannot create databases).
//   npm run setup
require('dotenv').config();
const fs = require('fs'), path = require('path'), db = require('./lib/db');
(async () => {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8').split('\n')
    .filter(l => !/^\s*(CREATE DATABASE|USE)\b/i.test(l)).map(l => l.replace(/--.*$/, '')).join('\n');
  for (const stmt of sql.split(';').map(s => s.trim()).filter(Boolean)) await db.query(stmt);
  await require('./lib/migrate')(db);
  console.log('Tables are ready in database "' + (process.env.DB_NAME || 'vct_portal') + '". Next: npm run seed');
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
