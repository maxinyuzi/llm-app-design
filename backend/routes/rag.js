// backend/routes/rag.js —— 知识库接口：上传 / 列表 / 删除 / 问答
// 上传模块：multer 本地保存 + 格式与大小校验 + 文本解析 + 切分向量化入库
const path = require('path');
const fs = require('fs');
const express = require('express');
const multer = require('multer');
const { ok, fail } = require('../utils/response');
const rag = require('../services/rag');
const { query } = require('../db');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_EXT = ['.txt', '.md', '.pdf'];
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, Date.now() + '-' + Math.random().toString(36).slice(2, 8) + ext);
  }
});
const upload = multer({ storage, limits: { fileSize: MAX_SIZE } });

// 知识库文件上传（格式校验：仅 txt/md/pdf）
router.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return fail(res, 4001, '未收到文件，字段名必须为 file');
  const ext = path.extname(req.file.originalname).toLowerCase();
  if (!ALLOWED_EXT.includes(ext)) {
    fs.unlinkSync(req.file.path); // 删除不合格文件
    return fail(res, 4002, '不支持的文件格式，仅允许 ' + ALLOWED_EXT.join(' / '));
  }
  try {
    const text = await rag.parseFile(req.file.path, ext);
    if (!text || !text.trim()) throw new Error('文件内容为空或无法提取文本');
    const [r] = await query(
      `INSERT INTO kb_documents(filename, original_name, size, ext, status, created_at)
       VALUES (?, ?, ?, ?, 'parsing', NOW())`,
      [req.file.filename, req.file.originalname, req.file.size, ext]
    );
    const chunkCount = await rag.ingestDocument(r.insertId, text);
    return ok(res, { id: r.insertId, name: req.file.originalname, chunkCount }, `上传成功，已切分为 ${chunkCount} 个片段并完成向量化`);
  } catch (e) {
    console.error('[RAG] 入库失败：', e.message);
    fail(res, e.code || 5001, '知识库入库失败：' + e.message);
  }
});

// 文件列表
router.get('/documents', async (req, res) => {
  try {
    const [rows] = await query(
      `SELECT id, original_name AS name, size, ext, status, chunk_count, created_at
       FROM kb_documents ORDER BY id DESC`
    );
    ok(res, rows);
  } catch (e) {
    fail(res, 2004, '查询知识库列表失败（请检查数据库连接与建表 SQL）：' + e.message);
  }
});

// 删除文件及其全部片段
router.delete('/documents/:id', async (req, res) => {
  try {
    const [rows] = await query('SELECT * FROM kb_documents WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return fail(res, 4003, '文档不存在');
    const doc = rows[0];
    await query('DELETE FROM kb_chunks WHERE doc_id = ?', [doc.id]);
    await query('DELETE FROM kb_documents WHERE id = ?', [doc.id]);
    const filePath = path.join(UPLOAD_DIR, doc.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    ok(res, { id: doc.id }, '删除成功');
  } catch (e) {
    fail(res, 2005, '删除失败：' + e.message);
  }
});

// 知识库问答：Top-K 检索 + 引用来源
router.post('/ask', async (req, res) => {
  const { question } = req.body || {};
  if (typeof question !== 'string' || !question.trim()) {
    return fail(res, 4004, 'question 不能为空');
  }
  try {
    const result = await rag.answerQuestion(question.trim());
    ok(res, result);
  } catch (e) {
    console.error('[RAG] 问答失败：', e.message);
    fail(res, e.code || 5001, '大模型调用失败：' + e.message);
  }
});

module.exports = router;
