// backend/services/harness.js —— Harness Engineering：商业评论情感分类的结构化输出
// 流程：设计好的 JSON 结构约束 → system prompt + 少样本示例 → 模型输出 → JSON 解析与
// 字段/类型校验 → 失败自动重试 → 重试耗尽走兜底结果（need_review = true）

const llm = require('./llm');

// 预先设计并固化的返回 JSON 结构（见实验指导书代码 2）
const OUTPUT_SCHEMA = `{
  "sentiment": "positive | neutral | negative",   // 情感极性，三选一
  "confidence": 0.93,                             // 置信度，0~1 的小数
  "aspects": ["内容质量", "剪辑", "弹幕氛围"],    // 评论涉及的维度，数组，可为空
  "entities": [{ "name": "某某UP主", "type": "up | video | anime | brand | vtuber" }],
  "summary": "一句话摘要，不超过 30 字",
  "need_review": false                            // 置信度低于 0.6 时应为 true
}`;

const SYSTEM_PROMPT = `你是哔哩哔哩（B站）视频评论分析引擎，负责对B站评论区内容做情感分类与实体抽取。
你的任务：阅读一条B站视频评论/弹幕，输出符合下面 JSON 结构的分析结果，除 JSON 外不要输出任何其他文字。

输出 JSON 结构（字段名与类型必须完全一致）：
${OUTPUT_SCHEMA}

约束：
1. sentiment 只能取 positive / neutral / negative 之一。
2. confidence 是 0~1 的小数，表示你对判断的确信程度。
3. aspects 从 [内容质量, 剪辑, 画质, 音效, UP主, 弹幕氛围, 更新频率, 官方运营] 中选取，没有则为空数组 []。
4. entities 提取评论中出现的 UP主、视频、番剧、品牌或虚拟主播名称，没有则为空数组 []。
5. need_review：confidence < 0.6 时为 true，否则为 false。
6. 只输出一个合法 JSON 对象，不要输出 markdown 代码块标记或解释文字。`;

// 少样本示例（few-shot）：固化输入输出格式
const FEW_SHOT = [
  {
    role: 'user',
    content: 'UP主剪辑太强了，节奏紧凑不拖沓，就是更新太慢，一周一更等得好辛苦。'
  },
  {
    role: 'assistant',
    content: JSON.stringify({
      sentiment: 'positive',
      confidence: 0.88,
      aspects: ['内容质量', '剪辑', '更新频率'],
      entities: [{ name: 'UP主', type: 'up' }],
      summary: '剪辑出色，更新偏慢。',
      need_review: false
    })
  },
  {
    role: 'user',
    content: '标题党，视频内容和封面完全不符，画质还糊得像马赛克，取关了。'
  },
  {
    role: 'assistant',
    content: JSON.stringify({
      sentiment: 'negative',
      confidence: 0.95,
      aspects: ['内容质量', '画质'],
      entities: [],
      summary: '标题党，画质差，已取关。',
      need_review: false
    })
  }
];

// 字段与类型校验：任何一项不合法都判定解析失败
function validate(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return '输出不是 JSON 对象';
  const sentiments = ['positive', 'neutral', 'negative'];
  if (!sentiments.includes(obj.sentiment)) return 'sentiment 字段缺失或不在 positive/neutral/negative 中';
  if (typeof obj.confidence !== 'number' || obj.confidence < 0 || obj.confidence > 1) {
    return 'confidence 必须是 0~1 的数字';
  }
  if (!Array.isArray(obj.aspects)) return 'aspects 必须是数组';
  if (!Array.isArray(obj.entities)) return 'entities 必须是数组';
  for (const en of obj.entities) {
    if (!en || typeof en.name !== 'string' || typeof en.type !== 'string') {
      return 'entities 元素必须包含 name 与 type 字符串字段';
    }
  }
  if (typeof obj.summary !== 'string' || !obj.summary.trim()) return 'summary 缺失或为空';
  if (typeof obj.need_review !== 'boolean') return 'need_review 必须是布尔值';
  return null;
}

// 从模型输出中提取 JSON（兼容 ```json 包裹与前后杂文字）
function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) throw new Error('输出中未找到 JSON 对象');
  return JSON.parse(candidate.slice(start, end + 1));
}

// 兜底结果：重试耗尽后返回，标记人工复核
function fallback(comment, reason) {
  return {
    sentiment: 'neutral',
    confidence: 0,
    aspects: [],
    entities: [],
    summary: '解析失败，等待人工复核：' + comment.slice(0, 30),
    need_review: true,
    _fallback: true,
    _reason: reason
  };
}

// 主入口：最多调用 3 次（首次 + 2 次重试），每次失败把错误反馈给模型修正
async function analyzeComment(comment) {
  const MAX_RETRY = 2;
  let lastError = '';

  for (let attempt = 0; attempt <= MAX_RETRY; attempt++) {
    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...FEW_SHOT,
      { role: 'user', content: attempt === 0 ? comment : `${comment}\n\n注意：上一次输出未通过校验（${lastError}），请严格按 JSON 结构重新输出。` }
    ];
    const { content } = await llm.chat(messages, { temperature: attempt === 0 ? 0.2 : 0, jsonMode: true });
    try {
      const obj = extractJson(content);
      const err = validate(obj);
      if (err) throw new Error(err);
      // 低置信度自动标记人工复核
      if (obj.confidence < 0.6) obj.need_review = true;
      return { result: obj, attempts: attempt + 1 };
    } catch (pe) {
      lastError = pe.message;
      console.warn(`[Harness] 第 ${attempt + 1} 次解析/校验失败：${pe.message}`);
    }
  }
  return { result: fallback(comment, lastError), attempts: MAX_RETRY + 1 };
}

module.exports = { analyzeComment, OUTPUT_SCHEMA, SYSTEM_PROMPT };
