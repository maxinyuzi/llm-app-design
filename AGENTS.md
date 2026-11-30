# 项目协作规范（AGENTS.md）

本项目为《高级网页设计I》LLM应用设计实验项目，选题为：**知识库管理（RAG）+ Harness Engineering（结构化输出）**。

## 目录结构约定

```
project/
├── AGENTS.md              # 本规范文件
├── README.md              # 环境要求、启动步骤、配置项与功能清单
├── yuanlei_prompt.md      # AI 开发指令记录（时间 | 提示词全文 | 大模型名称）
├── frontend/              # 前端：仅原生 HTML/CSS/JavaScript，禁止引入框架与 CDN
│   ├── index.html         # 导航入口页
│   ├── rag.html           # RAG 知识库问答页
│   ├── harness.html       # 商业评论情感分析页
│   ├── css/  js/
├── backend/               # 后端：Node.js + Express 中间层
│   ├── server.js          # 入口，端口 8325，express.static 托管前端
│   ├── routes/            # 路由（所有接口以 /api/ 为前缀）
│   ├── services/          # LLM 调用、RAG 检索、结构化输出解析
│   ├── sql/init.sql       # 建表 SQL 与测试数据
│   ├── yuan_interface.md  # 接口清单（路径、方法、参数、响应示例）
│   ├── yuan_database.md   # 数据库文档（表结构、测试数据说明）
│   ├── .env               # 环境变量（绝不提交、绝不出现在代码与文档中）
│   └── uploads/           # 用户上传的知识库文件
```

## 硬性规则

1. API Key、数据库密码等凭据只允许写在 `backend/.env`，任何情况下不得出现在前端代码、后端源码、AGENTS.md、README、文档与 git 提交记录中。
2. `.gitignore` 必须排除 `node_modules/`、`backend/.env`、`backend/uploads/`。
3. 所有后端接口统一响应格式：`{ "code": 0, "msg": "提示信息", "data": { } }`，code 为 0 表示成功，非 0 表示失败。
4. 前端不引入任何第三方框架、UI 库与 CDN 链接，仅使用原生 HTML/CSS/JavaScript。
5. 后端服务端口固定为 8325（学号后三位），前端页面由 `express.static` 托管。
6. 允许跨域（cors），请求体与响应体打印到终端，便于取证与调试。
7. 每次向 AI 发出开发指令后，向 `yuanlei_prompt.md` 追加一条记录：`时间 | 提示词全文 | 大模型名称`。
8. 接口与数据库的每次变更必须同步更新 `backend/yuan_interface.md` 与 `backend/yuan_database.md`。
9. 大模型服务默认使用硅基流动（SiliconFlow），对话模型 `deepseek-ai/DeepSeek-V4-Flash`，向量化模型 `BAAI/bge-m3`，通过 `LLM_BASE_URL` 配置。
10. 提交前删除 node_modules 与临时文件；报告与源码压缩包以“学号-姓名”命名。
