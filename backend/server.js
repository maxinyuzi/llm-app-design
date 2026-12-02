// backend/server.js —— 服务入口：Express 中间层，托管前端页面并挂载 /api 路由
// 业务场景：哔哩哔哩（B站）知识库问答（RAG）+ B站评论情感分析（Harness Engineering）
require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const aiRoutes = require('./routes/ai');
const ragRoutes = require('./routes/rag');
const harnessRoutes = require('./routes/harness');

const app = express();
const PORT = process.env.PORT || 8325;

// 跨域：允许所有来源（实验要求）
app.use(cors());

// 请求日志：打印方法、路径与请求体，便于取证与调试
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    console.log(`[请求] ${new Date().toLocaleString()} ${req.method} ${req.path}`, req.body || req.query || '');
  }
  next();
});

app.use(express.json({ limit: '2mb' }));

// 前端静态页面由 express.static 托管
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// 业务路由（统一 /api 前缀）
app.use('/api/ai', aiRoutes);
app.use('/api/rag', ragRoutes);
app.use('/api/harness', harnessRoutes);

// 404 兜底
app.use((req, res) => {
  res.status(404).json({ code: 4040, msg: '接口不存在：' + req.path, data: null });
});

// 全局错误兜底
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('[异常]', err.message);
  res.status(500).json({ code: 5000, msg: '服务器内部错误：' + err.message, data: null });
});

app.listen(PORT, () => {
  console.log('==============================================');
  console.log('  B站知识库问答与评论分析系统（LLM应用设计实验）');
  console.log(`  服务已启动：http://localhost:${PORT}`);
  console.log(`  导航页      http://localhost:${PORT}/`);
  console.log(`  RAG 知识库  http://localhost:${PORT}/rag.html`);
  console.log(`  评论分析    http://localhost:${PORT}/harness.html`);
  console.log(`  对话模型    ${process.env.LLM_MODEL || 'deepseek-ai/DeepSeek-V4-Flash'}`);
  console.log(`  向量模型    ${process.env.LLM_EMBED_MODEL || 'BAAI/bge-m3'}`);
  console.log('==============================================');
});
