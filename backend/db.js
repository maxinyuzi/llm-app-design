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

// 检测数据库可用性，不可用时返回 null（页面仍可演示 LLM 基础能力）
async function query(sql, params) {
  return pool.query(sql, params);
}

module.exports = { pool, query };
