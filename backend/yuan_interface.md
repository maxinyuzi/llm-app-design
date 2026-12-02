# 接口清单（yuan_interface.md）

所有接口以 `/api/` 为前缀，响应统一格式：`{ "code": 0, "msg": "提示信息", "data": { } }`，code=0 成功，非 0 失败。
服务地址：`http://localhost:8325`（端口为学号后三位，可在 .env 修改）。
业务场景：哔哩哔哩（B站）知识库问答 + B站评论情感分析。

## 1. 基础对话

### POST /api/ai/chat

发送消息并获得大模型回复；数据库可用时消息自动落库。

请求体：

```json
{ "messages": [{ "role": "user", "content": "你好，介绍一下你自己" }] }
```

响应示例：

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "reply": "你好！我是一个 AI 助手……",
    "sessionId": 1,
    "usage": { "prompt_tokens": 25, "completion_tokens": 120, "total_tokens": 145 }
  }
}
```

错误码：1001 messages 为空；1002 消息格式错误；5001 大模型调用失败；5002 密钥无效；5003 限流；5005 API Key 未配置。

### GET /api/ai/sessions

会话列表（最近 50 条）。响应 `data`: `[{ "id": 1, "title": "B站投稿规范咨询", "created_at": "..." }]`

### GET /api/ai/sessions/:id/messages

历史消息回放。响应 `data`: `[{ "role": "user", "content": "...", "created_at": "..." }]`

## 2. RAG 知识库（B站文档）

### POST /api/rag/upload

上传知识库文件（multipart/form-data，字段名 `file`，仅 txt/md/pdf，≤5MB）。文件保存、解析、切分、向量化入库。

响应示例：

```json
{ "code": 0, "msg": "上传成功，已切分为 12 个片段并完成向量化", "data": { "id": 3, "name": "B站社区规则.txt", "chunkCount": 12 } }
```

错误码：4001 未收到文件；4002 格式不支持；5001 入库失败（含向量化失败）。

### GET /api/rag/documents

文件列表。响应 `data`: `[{ "id": 1, "name": "B站社区规则.txt", "size": 512, "ext": ".txt", "status": "ready", "chunk_count": 3, "created_at": "..." }]`

### DELETE /api/rag/documents/:id

删除文档及其全部片段与磁盘文件。响应 `data`: `{ "id": 1 }`

### POST /api/rag/ask

知识库问答：Top-3 检索 → 拼装上下文 → 生成回答。

请求体：

```json
{ "question": "投稿视频封面和标题有什么规范？" }
```

响应示例：

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "answer": "根据知识库，标题与封面不得使用夸张误导的“标题党”表述，封面应与视频内容一致……\n引用来源：片段1",
    "sources": [
      { "docName": "B站社区规则.txt", "seq": 1, "score": 0.8123, "excerpt": "标题与封面不得使用……" }
    ]
  }
}
```

错误码：4004 question 为空；5001 检索/生成失败。

## 3. Harness Engineering（B站评论结构化输出）

### POST /api/harness/analyze

B站视频评论情感分类：自然语言评论/弹幕 → 结构化 JSON。含解析校验、最多 2 次自动重试、兜底结果。

请求体：

```json
{ "comment": "UP主剪辑太强了，节奏紧凑不拖沓，就是更新太慢，一周一更等得好辛苦。" }
```

响应示例：

```json
{
  "code": 0,
  "msg": "ok",
  "data": {
    "sentiment": "positive",
    "confidence": 0.88,
    "aspects": ["内容质量", "剪辑", "更新频率"],
    "entities": [{ "name": "UP主", "type": "up" }],
    "summary": "剪辑出色，更新偏慢。",
    "need_review": false,
    "attempts": 1
  }
}
```

错误码：3001 comment 为空；3002 超过 500 字；5001 大模型调用失败。
兜底：解析重试耗尽时返回 `sentiment=neutral, confidence=0, need_review=true`，msg 提示“已返回兜底结果”。

### GET /api/harness/schema

返回约定的 JSON 结构与 system prompt（供前端展示与联调）。

### GET /api/harness/records

历史分析记录（最近 50 条）。响应 `data`: `[{ "id": 1, "comment": "...", "sentiment": "positive", "confidence": 0.88, "aspects": [...], "entities": [...], "summary": "...", "need_review": 0, "attempts": 1, "created_at": "..." }]`

## 变更记录

- 2026-12-02：全站重写，业务场景切换为哔哩哔哩（B站）：接口路径与响应格式不变，示例与测试数据全部 B站化。
