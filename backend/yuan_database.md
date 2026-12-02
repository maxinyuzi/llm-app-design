# 数据库文档（yuan_database.md）

> 仅凭本文档与 `backend/sql/init.sql` 即可重建数据库并复现全部数据。
> 业务场景：哔哩哔哩（B站）知识库问答与评论分析。

## 环境要求

- MySQL 8.0，库名 `llm_app`（utf8mb4）
- 连接参数配置于 `backend/.env`：`DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME`

## 重建步骤

```bash
mysql -u root -p < backend/sql/init.sql
```

## 表结构

### 1. chat_sessions —— 基础对话会话表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INT AI PK | 会话 ID |
| title | VARCHAR(100) | 会话标题（取首条消息前 50 字） |
| created_at | DATETIME | 创建时间 |

### 2. chat_messages —— 基础对话消息表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INT AI PK | 消息 ID |
| session_id | INT FK→chat_sessions.id | 所属会话 |
| role | ENUM(user, assistant) | 消息角色 |
| content | TEXT | 消息内容 |
| created_at | DATETIME | 时间 |

### 3. kb_documents —— RAG 知识库文档表（B站文档）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INT AI PK | 文档 ID |
| filename | VARCHAR(255) | 磁盘文件名 |
| original_name | VARCHAR(255) | 原始文件名 |
| size | INT | 字节数 |
| ext | VARCHAR(10) | 扩展名（txt/md/pdf） |
| status | ENUM(parsing, ready, failed) | 解析状态 |
| chunk_count | INT | 切分片段数 |
| created_at | DATETIME | 上传时间 |

### 4. kb_chunks —— RAG 知识库片段表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INT AI PK | 片段 ID |
| doc_id | INT FK→kb_documents.id | 所属文档，级联删除 |
| seq | INT | 片段顺序号 |
| content | TEXT | 片段文本 |
| embedding | JSON | BAAI/bge-m3 向量（JSON 数组） |
| created_at | DATETIME | 时间 |

### 5. analyze_records —— B站评论分析记录表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INT AI PK | 记录 ID |
| comment | TEXT | 原始评论/弹幕 |
| sentiment | VARCHAR(10) | positive / neutral / negative |
| confidence | DOUBLE | 置信度 0~1 |
| aspects | JSON | 评论维度数组（内容质量/剪辑/画质/音效/UP主/弹幕氛围/更新频率/官方运营） |
| entities | JSON | 实体数组 [{name,type}]（UP主/视频/番剧/品牌/虚拟主播） |
| summary | VARCHAR(200) | 一句话摘要 |
| need_review | TINYINT(1) | 低置信度人工复核标记 |
| model | VARCHAR(100) | 使用的模型名 |
| attempts | INT | 解析重试次数 |
| created_at | DATETIME | 时间 |

## 测试数据说明

`init.sql` 内置测试数据共 16 行（满足 ≥8 条要求，均为哔哩哔哩场景）：

- chat_sessions：2 条（RAG 检索原理咨询、B站投稿规范咨询）
- chat_messages：6 条（两个会话的问答对，含 B站创作规范问答）
- kb_documents：2 条（B站社区规则.txt、创作规范与投稿须知.txt，状态 ready；实际向量由上传接口生成，测试行不含 embedding）
- analyze_records：6 条（B站视频评论正/负/中性样例及一条低置信度 need_review=1 样例）

> 注意：kb_chunks 表的 embedding 由上传接口实时调用向量化 API 生成，SQL 测试数据不写入该表；kb_documents 的两条测试行仅用于演示列表展示，如需真实问答请通过页面上传文件入库。

## 变更记录

- 2026-12-02：全站重写，测试数据切换为哔哩哔哩场景（5 张表结构与字段不变）。
