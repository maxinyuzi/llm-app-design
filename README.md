n'n'n'n'n'n'n'n'n'nnnnnnnnnnn# LLM应用设计 —— RAG 知识库问答 + Harness Engineering 结构化输出

《高级网页设计I》LLM应用设计实验项目。前后端分离架构调用大语言模型 API，后端使用 Node.js + Express 搭建中间层屏蔽 API Key 并解决跨域，前端仅使用原生 HTML/CSS/JavaScript。

## 功能清单

| 模块 | 功能 |
|------|------|
| 导航页 | 项目入口，跳转到两个功能页 |
| RAG 知识库 | 文件上传（TXT/MD/PDF ≤5MB）、格式校验、文本解析与切分、向量化入库、Top-3 检索问答、引用来源标注、文件删除 |
| Harness Engineering | 哔哩哔哩视频评论情感分类 + 实体抽取，输出结构化 JSON（sentiment/confidence/aspects/entities/summary/need_review），含字段与类型校验、失败自动重试（≤2 次）、兜底结果 |
| 基础对话 | /api/ai/chat 基础对话接口（连通性验证用），消息落库与历史回放 |

## 环境要求

- Node.js ≥ 18（推荐 22+）
- MySQL 8.0
- 硅基流动（SiliconFlow）API Key（注册后在控制台申请）
- Chrome 或 Edge 浏览器

## 启动步骤

```bash
# 1. 安装后端依赖
cd backend
npm install

# 2. 配置环境变量：复制 .env.example 为 .env，填入 API Key 与数据库密码
#    Windows PowerShell:
copy .env.example .env
#    编辑 backend/.env 填入 LLM_API_KEY、DB_PASSWORD

# 3. 初始化数据库（库名 llm_app）
mysql -u root -p < backend/sql/init.sql

# 4. 启动服务（在项目根目录）
cd ..
npm start
# 或开发模式：npm run dev

# 5. 浏览器访问
#    导航页      http://localhost:8325/
#    RAG 页      http://localhost:8325/rag.html
#    情感分析页  http://localhost:8325/harness.html
```

## 配置项（backend/.env）

| 变量 | 说明 |
|------|------|
| LLM_BASE_URL | 大模型服务地址，默认 https://api.siliconflow.cn/v1 |
| LLM_API_KEY | 硅基流动 API Key（绝不提交到 git） |
| LLM_MODEL | 对话模型，默认 deepseek-ai/DeepSeek-V4-Flash |
| LLM_EMBED_MODEL | 向量化模型，默认 BAAI/bge-m3 |
| DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME | MySQL 连接参数，库名 llm_app |
| PORT | 服务端口，固定 8325 |

## 接口与数据库文档

- 接口清单：[backend/yuan_interface.md](backend/yuan_interface.md)
- 数据库文档：[backend/yuan_database.md](backend/yuan_database.md)
- 建表 SQL：[backend/sql/init.sql](backend/sql/init.sql)

## 目录结构

```
├── AGENTS.md               # 项目协作规范
├── README.md               # 本文件
├── yuanlei_prompt.md       # AI 开发指令记录
├── frontend/               # 原生 HTML/CSS/JS 前端
│   ├── index.html / rag.html / harness.html
│   ├── css/style.css
│   └── js/common.js / rag.js / harness.js
└── backend/                # Node.js + Express 中间层
    ├── server.js           # 入口，端口 8325，托管前端静态页面
    ├── db.js               # MySQL 连接池
    ├── routes/             # ai.js / rag.js / harness.js
    ├── services/           # llm.js / rag.js / harness.js
    ├── sql/init.sql        # 建表与测试数据
    ├── .env                # 环境变量（已 gitignore）
    ├── uploads/            # 上传文件（已 gitignore）
    ├── yuan_interface.md   # 接口清单
    └── yuan_database.md    # 数据库文档
```

## 注意事项

- API Key 只保存在 `backend/.env`，不出现在前端代码与 git 提交中
- 所有接口统一响应 `{ code, msg, data }`，code=0 成功
- 后端终端与浏览器控制台均会打印发送给大模型的提示词与返回内容，便于取证
- 数据库未连接时，对话与分析功能仍可使用，仅消息与记录不落库
