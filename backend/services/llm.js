// backend/services/llm.js —— 大模型调用封装：chat/completions 与 embeddings
// API Key 仅保存在服务端（.env），前端永远不接触密钥

const LLM_BASE_URL = process.env.LLM_BASE_URL || 'https://api.siliconflow.cn/v1';
const LLM_API_KEY = process.env.LLM_API_KEY || '';
const LLM_MODEL = process.env.LLM_MODEL || 'deepseek-ai/DeepSeek-V4-Flash';
const LLM_EMBED_MODEL = process.env.LLM_EMBED_MODEL || 'BAAI/bge-m3';
const TIMEOUT_MS = 60000;

// 统一响应码映射：按 HTTP 状态码转为业务错误码
function mapErrorCode(status) {
  if (status === 401) return 5002; // 密钥无效
  if (status === 429) return 5003; // 限流
  if (status === 400) return 5004; // 请求体错误
  return 5001;                     // 其他调用失败
}

// 对话补全：messages = [{ role: 'system'|'user'|'assistant', content: '...' }]
async function chat(messages, { temperature = 0.7, jsonMode = false } = {}) {
  if (!LLM_API_KEY || LLM_API_KEY.startsWith('sk-xxxx')) {
    const err = new Error('LLM_API_KEY 未配置，请先在 backend/.env 中填入硅基流动的 API Key');
    err.code = 5005;
    throw err;
  }
  const body = {
    model: LLM_MODEL,
    messages,
    stream: false,
    temperature
  };
  if (jsonMode) body.response_format = { type: 'json_object' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(LLM_BASE_URL + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + LLM_API_KEY
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!resp.ok) {
      const text = await resp.text();
      console.error(`[LLM] 调用失败 HTTP ${resp.status}:`, text.slice(0, 500));
      const err = new Error(`大模型接口返回 HTTP ${resp.status}`);
      err.code = mapErrorCode(resp.status);
      throw err;
    }
    const data = await resp.json();
    const content = data.choices[0].message.content;
    const usage = data.usage || {};
    // 终端留证：发送给大模型的提示词与收到的回复（截图取证用）
    console.log('[LLM] 发送提示词：', JSON.stringify(messages, null, 2));
    console.log('[LLM] 模型返回：', content);
    console.log('[LLM] Token 用量：', JSON.stringify(usage));
    return { content, usage };
  } finally {
    clearTimeout(timer);
  }
}

// 向量化：输入字符串数组，返回向量数组（RAG 入库与检索共用）
async function embed(texts) {
  if (!LLM_API_KEY || LLM_API_KEY.startsWith('sk-xxxx')) {
    const err = new Error('LLM_API_KEY 未配置');
    err.code = 5005;
    throw err;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(LLM_BASE_URL + '/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + LLM_API_KEY
      },
      body: JSON.stringify({ model: LLM_EMBED_MODEL, input: texts }),
      signal: controller.signal
    });
    if (!resp.ok) {
      const text = await resp.text();
      console.error(`[Embed] 调用失败 HTTP ${resp.status}:`, text.slice(0, 500));
      const err = new Error(`向量化接口返回 HTTP ${resp.status}`);
      err.code = mapErrorCode(resp.status);
      throw err;
    }
    const data = await resp.json();
    return data.data.map((d) => d.embedding);
  } finally {
    clearTimeout(timer);
  }
}

// 余弦相似度（知识库片段检索用）
function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}

module.exports = { chat, embed, cosine, LLM_MODEL, LLM_EMBED_MODEL };
