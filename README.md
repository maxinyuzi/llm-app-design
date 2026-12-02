# B站知识库问答与评论分析系统（LLM应用设计实验）

《高级网页设计I》LLM 应用设计实验项目。前后端分离调用大语言模型 API，选题为实验指导书推荐的组合：**知识库管理（RAG，第二类）+ Harness Engineering 结构化输出（第三类）**，业务场景围绕**哔哩哔哩（B站）**：知识库问答面向 B站社区规则、创作规范等私有文档；结构化输出面向 B站视频评论/弹幕的情感分类与实体抽取。

## 环境要求

| 依赖 | 版本 | 说明 |
|------|------|------|
| Node.js | ≥ 18 | 需内置 fetch（18+ 自带） |
| MySQL | 8.0 | 存储会话、知识库向量、分析记录 |
| 硅基流动 API Key | - | https://cloud.siliconflow.cn 注册创建 |

## 快速启动

```bash
# 1. 安装依赖（在项目根目录）
npm install

# 2. 配置 backend/.env（参考 backend/.env.example，填入你的 API Key 与数据库密码）

# 3. 建库建表（测试数据一并写入）
mysql -u root -p < backend/sql/init.sql

# 4. 启动
npm start
```

访问：

| 页面 | 地址 |
|------|------|
| 导航页 | http://localhost:8325/ |
| B站知识库问答（RAG） | http://localhost:8325/rag.html |
| B站评论情感分析（Harness） | http://localhost:8325/harness.html |

## 配置项（backend/.env）

| 变量 | 说明 |
|------|------|
| LLM_API_KEY | 硅基流动 API Key（必填，绝不提交到 git） |
| LLM_BASE_URL | 大模型服务地址，默认 https://api.siliconflow.cn/v1 |
| LLM_MODEL | 对话模型，默认 deepseek-ai/DeepSeek-V4-Flash |
| LLM_EMBED_MODEL | 向量化模型，默认 BAAI/bge-m3 |
| DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME | MySQL 连接参数 |
| PORT | 服务端口，默认 8325 |

## 功能清单

| 方向 | 功能 |
|------|------|
| 基础对话 | /api/ai/chat 多轮对话，消息持久化到 MySQL |
| 知识库管理（RAG） | 文件上传（TXT/MD/PDF，≤5MB）→ 文本解析 → 500 字/段切分（50 字重叠）→ bge-m3 向量化入库 → 提问 Top-3 余弦检索 → 大模型基于片段回答并标注引用来源（文档名/片段序号/相似度）；支持文档列表与删除 |
| Harness Engineering | 哔哩哔哩视频评论情感分类 + 实体抽取，输出结构化 JSON（sentiment/confidence/aspects/entities/summary/need_review），含字段与类型校验、失败自动重试（≤2 次）、兜底结果（need_review=true 人工复核） |
| 通用 | 统一响应 `{code,msg,data}`；请求/回复打印到终端供取证；数据库不可用时 LLM 功能降级可用 |

## 目录结构

```
project/
├── AGENTS.md              # 项目协作规范
├── README.md              # 本文件
├── yuanlei_prompt.md      # AI 开发指令记录（时间 | 提示词 | 大模型）
├── frontend/              # 原生 HTML/CSS/JS（零框架零 CDN）
│   ├── index.html         # 导航页
│   ├── rag.html           # B站知识库问答页
│   ├── harness.html       # B站评论情感分析页
│   ├── css/style.css
│   └── js/ common.js rag.js harness.js
├── backend/
│   ├── server.js          # 入口（端口 8325，express.static 托管前端）
│   ├── db.js              # MySQL 连接池
│   ├── routes/            # ai.js / rag.js / harness.js（/api/ 前缀）
│   ├── services/          # llm.js（模型调用） rag.js（RAG） harness.js（结构化输出）
│   ├── utils/response.js  # 统一响应
│   ├── sql/init.sql       # 建表 SQL + 测试数据（B站场景）
│   ├── yuan_interface.md  # 接口清单
│   ├── yuan_database.md   # 数据库文档
│   ├── .env               # 环境变量（绝不提交）
│   └── uploads/           # 上传的知识库文件
└── 学号-姓名.docx          # 项目报告
```

## 实验要点对照

- **API Key 服务端保管**：仅存在于 `backend/.env`，前端与文档中无任何密钥
- **跨域**：后端 cors 放行，前端同源部署无跨域问题
- **提示词设计**：结构化输出使用 JSON Schema 约束 + 少样本示例（few-shot），校验失败把错误反馈给模型自动重试
- **RAG 关键步骤**：切分 → 向量化 → 存储 → 相似度检索 → 拼装上下文 → 引用来源
- **取证**：所有发送给大模型的提示词与回复均打印到后端终端
