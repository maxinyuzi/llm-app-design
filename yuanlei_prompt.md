# AI 开发指令记录（yuanlei_prompt.md）

> 按约定格式追加记录：时间 | 提示词全文 | 大模型名称

2026-11-30 10:00 | 我在完成《高级网页设计I》LLM应用设计实验。请根据实验指导书帮我规划项目：前后端分离架构，Node.js+Express 中间层调用大模型 API，前端原生 HTML/CSS/JS，选题做 RAG 知识库问答 + Harness Engineering 评论情感分类两个方向。请给出目录结构、数据表设计、接口清单和实施步骤。 | GLM-5.3-Flash（Trae）

2026-11-30 10:05 | 按照 AGENTS.md 规范创建项目骨架：根目录含 .gitignore（排除 node_modules、backend/.env、uploads）、AGENTS.md、README.md、根 package.json（start 脚本）；backend 下创建 package.json（express、dotenv、cors、multer、mysql2、pdf-parse）、.env.example（LLM_BASE_URL/LLM_API_KEY/LLM_MODEL/LLM_EMBED_MODEL/DB_*/PORT=8325）。 | GLM-5.3-Flash（Trae）

2026-11-30 10:10 | 实现 backend/server.js：Express 入口，端口 8325，cors 允许所有来源，express.static 托管 frontend，挂载 /api/ai、/api/rag、/api/harness 路由，/api 请求打印方法、路径、请求体到终端，404 与全局错误兜底统一响应 {code,msg,data}。再实现 db.js（mysql2/promise 连接池）与 utils/response.js（ok/fail 统一响应）。 | GLM-5.3-Flash（Trae）

2026-11-30 10:15 | 实现 backend/services/llm.js：chat(messages,{temperature,jsonMode}) 调用 LLM_BASE_URL/chat/completions，Authorization Bearer 从 .env 读取，60 秒超时，HTTP 401/429/400 映射为业务错误码 5002/5003/5004，终端打印发送的 messages 与模型返回内容（截图取证用）；embed(texts) 调用 /embeddings（BAAI/bge-m3）；cosine(a,b) 余弦相似度。 | GLM-5.3-Flash（Trae）

2026-11-30 10:20 | 实现 Harness Engineering：services/harness.js 中先固化返回 JSON 结构（sentiment/confidence/aspects/entities/summary/need_review，见指导书代码2），system prompt 明确角色为电商评论分析引擎并声明只输出 JSON；加两条 few-shot 示例；extractJson 兼容 ```json 包裹；validate 做字段与类型校验；analyzeComment 最多调用 3 次，重试时把上一次校验失败原因反馈给模型；confidence<0.6 自动 need_review=true；重试耗尽返回兜底结果（neutral、confidence=0、need_review=true）。路由 routes/harness.js 提供 POST /api/harness/analyze（评论落库 analyze_records）、GET /api/harness/schema、GET /api/harness/records。 | GLM-5.3-Flash（Trae）

2026-11-30 10:25 | 实现 RAG：services/rag.js 提供 parseFile（txt/md 直接读文本，pdf 用 pdf-parse）、splitText（500 字符块、50 字符重叠、按段落聚合并对超长单段按句切）、ingestDocument（切分→embed→写 kb_chunks，embedding 存 JSON，更新 kb_documents 状态与 chunk_count）、retrieve（问题向量化后与全部片段算余弦相似度取 Top-3）、answerQuestion（片段拼装进 system prompt，要求仅依据知识回答并标注"引用来源：片段X"）。路由 routes/rag.js 用 multer 实现上传（字段 file，仅 .txt/.md/.pdf，≤5MB，非法扩展删除文件并返回 4002），另有 documents 列表、DELETE 删除（级联删片段与磁盘文件）、POST ask 问答。 | GLM-5.3-Flash（Trae）

2026-11-30 10:30 | 编写 backend/sql/init.sql：建库 llm_app（utf8mb4），5 张表 chat_sessions、chat_messages、kb_documents、kb_chunks（embedding JSON）、analyze_records（aspects/entities JSON），外键与索引齐全；测试数据共 16 行：2 会话 + 6 消息 + 2 知识库文档（模拟 ready）+ 6 条评论分析记录（含一条低置信度 need_review=1）。同步编写 yuan_database.md 与 yuan_interface.md（10 个接口：路径、方法、请求参数、响应 JSON 示例、错误码）。 | GLM-5.3-Flash（Trae）

2026-11-30 10:35 | 实现前端（原生 HTML/CSS/JS，禁止框架与 CDN）：index.html 导航页两张卡片分别链接 rag.html 与 harness.html（任意页面跳转不超过两次点击）；css/style.css 统一主题（消息气泡、卡片、徽章、响应式 860px 断点）；js/common.js 封装 api() 统一 fetch，所有请求与响应 console.log 留证，renderInline 渲染加粗与行内代码；rag.html/js/rag.js 左侧文件上传列表（上传进度提示、状态徽章、删除确认）+ 右侧问答区（Enter 发送 Shift+Enter 换行、加载提示、引用来源列表）；harness.html/js/harness.js 评论输入、示例填充、结果卡片（情感/置信度/维度/实体/摘要/人工复核标记）、模型原始 JSON 展示、历史记录列表。 | GLM-5.3-Flash（Trae）

2026-11-30 10:40 | 编写 README.md（环境要求、启动步骤、配置项、功能清单）与 yuanlei_prompt.md；安装依赖 npm install；执行 git init、首次提交；启动服务验证三个页面可访问、接口返回统一格式。 | GLM-5.3-Flash（Trae）

2026-11-30 10:45 | 配置 backend/.env（LLM_API_KEY、DB_PASSWORD 只写入 .env，不进代码与文档）；执行 init.sql 建库建表；npm start 启动服务，逐页功能自测并截屏留证。 | GLM-5.3-Flash（Trae）

2026-12-02 11:30 | 前端视觉升级：渐变头部、功能亮点卡片、纯 CSS 架构流程图、示例 chips、置信度进度条、入场动画；内容补齐统计栏与工作原理说明。保持零框架零 CDN。 | GLM-5.3-Flash（Trae）

2026-12-02 12:00 | 业务场景全面切换为哔哩哔哩（B站）：Harness system prompt 改为 B站视频评论分析引擎（维度改为内容质量/剪辑/画质/音效/UP主/弹幕氛围/更新频率/官方运营，实体改为 UP主/视频/番剧/品牌/虚拟主播），few-shot 示例与前端示例 chips 换成B站评论，init.sql 测试数据 16 行全部 B站化，同步更新 yuan_interface.md、yuan_database.md、README.md 与项目报告。 | GLM-5.3-Flash（Trae）

2026-12-02 14:50 | 全部推翻重做：按 AGENTS.md 目录规范原地重写整个项目，业务场景从设计之初就围绕哔哩哔哩——后端（server.js 启动横幅、db.js 连接池与降级探测、llm.js chat/embed/cosine 与错误码映射、harness.js B站评论引擎、rag.js B站知识库、routes 三组接口）、前端（B站粉 #fb7299 + 蓝 #23ade5 主题、弹幕风聊天气泡、导航三卡含哔哩哔哩外链、Toast 提示、事件委托删除）、init.sql（B站测试数据）、yuan_interface.md / yuan_database.md / README.md 全量重写。保持统一响应 {code,msg,data}、端口 8325、API Key 仅存 .env、前端零框架零 CDN。 | GLM-5.3-Flash（Trae）
