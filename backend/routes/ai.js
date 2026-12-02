// backend/routes/ai.js —— 基础对话接口：/api/ai/chat
// 校验请求 → 组装 messages → 转发大模型 → 持久化消息（数据库可用时）→ 统一响应
const express = require('express');
const { ok, fail } = require('../utils/response');
const llm = require('../services/llm');
const { query, checkAvailable } = require('../db');

const router = express.Router();

router.post('/chat', async (req, res) => {
  const { messages, sessionId } = req.body || {};
  // 输入校验：messages 必须是非空数组，且每条含合法 role 与非空 content
  if (!Array.isArray(messages) || messages.length === 0) {
    return fail(res, 1001, 'messages 不能为空，格式：[{ role, content }]');
  }
  const validRoles = ['system', 'user', 'assistant'];
  for (const m of messages) {
    if (!m || !validRoles.includes(m.role) || typeof m.content !== 'string' || !m.content.trim()) {
      return fail(res, 1002, '消息格式错误：role 必须为 system/user/assistant，content 不能为空');
    }
  }

  try {
    const { content, usage } = await llm.chat(messages);
    // 会话持久化（数据库不可用时不影响对话主流程）
    if (await checkAvailable()) {
      try {
        let sid = sessionId;
        if (!sid) {
          const [r] = await query(
            'INSERT INTO chat_sessions(title, created_at) VALUES(?, NOW())',
            [(messages[messages.length - 1].content || '新会话').slice(0, 50)]
          );
          sid = r.insertId;
        }
        for (const m of messages.filter((x) => x.role !== 'system')) {
          await query(
            'INSERT INTO chat_messages(session_id, role, content, created_at) VALUES(?, ?, ?, NOW())',
            [sid, m.role, m.content]
          );
        }
        return ok(res, { reply: content, sessionId: sid, usage }, 'ok');
      } catch (dbErr) {
        console.error('[DB] 会话持久化失败（不影响回复）：', dbErr.message);
        return ok(res, { reply: content, usage }, 'ok（消息未持久化）');
      }
    }
    return ok(res, { reply: content, usage }, 'ok（数据库未连接，消息未持久化）');
  } catch (e) {
    console.error('[LLM] 调用失败：', e.message);
    return fail(res, e.code || 5001, '大模型调用失败：' + e.message);
  }
});

// 会话列表与历史回放
router.get('/sessions', async (req, res) => {
  try {
    const [rows] = await query(
      'SELECT id, title, created_at FROM chat_sessions ORDER BY id DESC LIMIT 50'
    );
    ok(res, rows);
  } catch (e) {
    fail(res, 2001, '查询会话失败（请检查数据库连接与建表 SQL）：' + e.message);
  }
});

router.get('/sessions/:id/messages', async (req, res) => {
  try {
    const [rows] = await query(
      'SELECT role, content, created_at FROM chat_messages WHERE session_id = ? ORDER BY id ASC',
      [req.params.id]
    );
    ok(res, rows);
  } catch (e) {
    fail(res, 2002, '查询历史消息失败：' + e.message);
  }
});

module.exports = router;
