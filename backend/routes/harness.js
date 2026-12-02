// backend/routes/harness.js —— 结构化输出接口：/api/harness/analyze、/api/harness/records
const express = require('express');
const { ok, fail } = require('../utils/response');
const harness = require('../services/harness');
const llm = require('../services/llm');
const { query } = require('../db');

const router = express.Router();

// B站视频评论情感分类：自然语言评论/弹幕 → 结构化 JSON
router.post('/analyze', async (req, res) => {
  const { comment } = req.body || {};
  if (typeof comment !== 'string' || !comment.trim()) {
    return fail(res, 3001, 'comment 不能为空');
  }
  if (comment.length > 500) {
    return fail(res, 3002, '评论过长，请控制在 500 字以内');
  }

  try {
    const { result, attempts } = await harness.analyzeComment(comment.trim());
    // 记录落库（数据库不可用不影响返回）
    try {
      await query(
        `INSERT INTO analyze_records
         (comment, sentiment, confidence, aspects, entities, summary, need_review, model, attempts, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          comment.trim(),
          result.sentiment,
          result.confidence,
          JSON.stringify(result.aspects),
          JSON.stringify(result.entities),
          result.summary,
          result.need_review ? 1 : 0,
          llm.LLM_MODEL,
          attempts
        ]
      );
    } catch (dbErr) {
      console.error('[DB] 分析记录落库失败（不影响返回）：', dbErr.message);
    }
    return ok(res, { ...result, attempts }, result._fallback ? '解析重试耗尽，已返回兜底结果' : 'ok');
  } catch (e) {
    console.error('[Harness] 分析失败：', e.message);
    return fail(res, e.code || 5001, '大模型调用失败：' + e.message);
  }
});

// 返回约定的 JSON 结构说明（供前端展示与联调）
router.get('/schema', (req, res) => {
  ok(res, { schema: harness.OUTPUT_SCHEMA, systemPrompt: harness.SYSTEM_PROMPT });
});

// 历史分析记录
router.get('/records', async (req, res) => {
  try {
    const [rows] = await query(
      `SELECT id, comment, sentiment, confidence, aspects, entities, summary, need_review, attempts, created_at
       FROM analyze_records ORDER BY id DESC LIMIT 50`
    );
    ok(res, rows);
  } catch (e) {
    fail(res, 2003, '查询分析记录失败（请检查数据库连接与建表 SQL）：' + e.message);
  }
});

module.exports = router;
