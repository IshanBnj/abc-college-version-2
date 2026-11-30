require('dotenv').config();
const mysql = require('mysql2/promise');
module.exports = mysql.createPool({
  host: process.env.DB_HOST || 'localhost', port: +process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'vct_portal', charset: 'utf8mb4',
  waitForConnections: true, connectionLimit: 10, enableKeepAlive: true,
  ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: false } : undefined,   // cloud databases need this
  decimalNumbers: true, dateStrings: true          // numbers stay numbers, dates stay 'YYYY-MM-DD'
});
