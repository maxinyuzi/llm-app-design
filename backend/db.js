// backend/db.js —— MySQL 连接池（mysql2/promise），凭据全部来自 .env
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'llm_app',
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4'
});

// 数据库是否可用（启动时探测一次，失败则降级：LLM 功能仍可用，仅不落库）
async function checkAvailable() {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (e) {
    console.error('[DB] 数据库不可用，相关功能降级为不落库：', e.message);
    return false;
  }
}

async function query(sql, params) {
  return pool.query(sql, params);
}

module.exports = { pool, query, checkAvailable };
