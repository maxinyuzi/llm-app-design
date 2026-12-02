// backend/services/rag.js —— RAG 知识库：文件解析 → 切分 → 向量化入库 → Top-K 检索
// 业务场景：B站社区规则、创作规范、投稿须知等私有文档的问答
const fs = require('fs');
const llm = require('./llm');
const { query } = require('../db');

const CHUNK_SIZE = 500;   // 每段目标字符数
const CHUNK_OVERLAP = 50; // 相邻段重叠字符数，避免语义被切断
const TOP_K = 3;          // 检索返回的最相关片段数

// 文本解析：支持 TXT / Markdown / PDF
async function parseFile(filePath, ext) {
  if (ext === '.pdf') {
    // pdf-parse 主入口在测试环境有副作用，直接引用核心模块
    const pdfParse = require('pdf-parse/lib/pdf-parse.js');
    const buffer = fs.readFileSync(filePath);
    const data = await pdfParse(buffer);
    return data.text;
  }
  return fs.readFileSync(filePath, 'utf-8');
}

// 文本切分：先按段落聚合成目标长度的块，带重叠
function splitText(text) {
  const clean = text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (!clean) return [];
  const chunks = [];
  let buf = '';
  const paragraphs = clean.split(/\n+/);
  for (const p of paragraphs) {
    const para = p.trim();
    if (!para) continue;
    if ((buf + '\n' + para).length <= CHUNK_SIZE) {
      buf = buf ? buf + '\n' + para : para;
    } else {
      if (buf) chunks.push(buf.trim());
      // 超长单段再按句切
      if (para.length > CHUNK_SIZE) {
        let piece = '';
        const sentences = para.split(/(?<=[。！？!?；;])\s*/);
        for (const s of sentences) {
          if ((piece + s).length > CHUNK_SIZE) {
            if (piece) chunks.push(piece.trim());
            piece = piece.slice(-CHUNK_OVERLAP) + s;
          } else {
            piece += s;
          }
        }
        buf = piece;
      } else {
        buf = para.slice(0, CHUNK_SIZE + CHUNK_OVERLAP);
      }
    }
  }
  if (buf && buf.trim()) chunks.push(buf.trim());
  return chunks.filter((c) => c.length > 10);
}

// 入库：切分 → 向量化 → 写入 kb_chunks
async function ingestDocument(docId, text) {
  const chunks = splitText(text);
  if (chunks.length === 0) throw new Error('文件解析后没有可用文本内容');
  const vectors = await llm.embed(chunks); // 与切分顺序一一对应
  for (let i = 0; i < chunks.length; i++) {
    await query(
      'INSERT INTO kb_chunks(doc_id, seq, content, embedding, created_at) VALUES (?, ?, ?, ?, NOW())',
      [docId, i, chunks[i], JSON.stringify(vectors[i])]
    );
  }
  await query('UPDATE kb_documents SET chunk_count = ?, status = ? WHERE id = ?', [
    chunks.length, 'ready', docId
  ]);
  return chunks.length;
}

// 检索：问题向量化后与全部片段算余弦相似度，取 Top-K
async function retrieve(question, topK = TOP_K) {
  const [qvec] = await llm.embed([question]);
  const [rows] = await query(
    `SELECT c.id, c.doc_id, c.seq, c.content, c.embedding, d.original_name
     FROM kb_chunks c JOIN kb_documents d ON c.doc_id = d.id
     WHERE d.status = 'ready'`
  );
  const scored = rows.map((r) => ({
    docId: r.doc_id,
    docName: r.original_name,
    seq: r.seq,
    content: r.content,
    score: llm.cosine(qvec, JSON.parse(r.embedding))
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

// RAG 问答：Top-K 片段拼装进提示词，要求模型基于知识作答并给出引用来源
async function answerQuestion(question) {
  const hits = await retrieve(question);
  if (hits.length === 0) {
    return { answer: '知识库为空或未检索到相关内容，请先上传 B站社区规则、创作规范等知识库文件。', sources: [], hits: [] };
  }
  const context = hits
    .map((h, i) => `[片段${i + 1}]（来源：${h.docName} 第${h.seq + 1}段，相似度 ${h.score.toFixed(3)}）\n${h.content}`)
    .join('\n\n');
  const messages = [
    {
      role: 'system',
      content:
        '你是 B站创作者助手，负责解答与哔哩哔哩社区规则、创作规范、投稿流程相关的问题。' +
        '请仅依据下面提供的知识库片段回答用户问题；' +
        '若片段不足以回答，请明确说明“知识库中没有相关内容”。' +
        '回答末尾用一行“引用来源：片段X、片段Y”标注使用的片段编号。\n\n' +
        '知识库片段：\n' + context
    },
    { role: 'user', content: question }
  ];
  const { content } = await llm.chat(messages, { temperature: 0.3 });
  return {
    answer: content,
    sources: hits.map((h) => ({ docName: h.docName, seq: h.seq + 1, score: Number(h.score.toFixed(4)), excerpt: h.content.slice(0, 120) })),
    hits
  };
}

module.exports = { parseFile, splitText, ingestDocument, retrieve, answerQuestion, TOP_K };
