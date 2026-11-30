-- backend/sql/init.sql —— 数据库建表脚本与测试数据
-- 数据库：MySQL 8.0，库名 llm_app（与 .env 中 DB_NAME 一致）
-- 使用方法：mysql -u root -p < backend/sql/init.sql  （或在 phpMyAdmin / Workbench 中执行）

CREATE DATABASE IF NOT EXISTS llm_app DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE llm_app;

-- 1. 基础对话：会话表
DROP TABLE IF EXISTS chat_messages;
DROP TABLE IF EXISTS chat_sessions;
CREATE TABLE chat_sessions (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  title      VARCHAR(100) NOT NULL DEFAULT '新会话',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. 基础对话：消息表
CREATE TABLE chat_messages (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  role       ENUM('user', 'assistant') NOT NULL,
  content    TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_session (session_id),
  CONSTRAINT fk_msg_session FOREIGN KEY (session_id) REFERENCES chat_sessions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. RAG：知识库文档表
DROP TABLE IF EXISTS kb_chunks;
DROP TABLE IF EXISTS kb_documents;
CREATE TABLE kb_documents (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  filename      VARCHAR(255) NOT NULL COMMENT '磁盘文件名',
  original_name VARCHAR(255) NOT NULL COMMENT '用户上传时的原始文件名',
  size          INT NOT NULL DEFAULT 0 COMMENT '字节数',
  ext           VARCHAR(10)  NOT NULL COMMENT '扩展名 txt/md/pdf',
  status        ENUM('parsing', 'ready', 'failed') NOT NULL DEFAULT 'parsing',
  chunk_count   INT NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. RAG：知识库片段表（embedding 以 JSON 数组存储向量）
CREATE TABLE kb_chunks (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  doc_id     INT NOT NULL,
  seq        INT NOT NULL DEFAULT 0 COMMENT '片段在文档中的顺序号',
  content    TEXT NOT NULL,
  embedding  JSON NOT NULL COMMENT 'BAAI/bge-m3 向量，JSON 数组',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_doc (doc_id),
  CONSTRAINT fk_chunk_doc FOREIGN KEY (doc_id) REFERENCES kb_documents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Harness：评论分析记录表
DROP TABLE IF EXISTS analyze_records;
CREATE TABLE analyze_records (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  comment     TEXT NOT NULL COMMENT '原始评论',
  sentiment   VARCHAR(10)  NOT NULL COMMENT 'positive/neutral/negative',
  confidence  DOUBLE NOT NULL DEFAULT 0,
  aspects     JSON NOT NULL COMMENT '评论维度数组',
  entities    JSON NOT NULL COMMENT '实体数组 [{name,type}]',
  summary     VARCHAR(200) NOT NULL,
  need_review TINYINT(1) NOT NULL DEFAULT 0 COMMENT '低置信度人工复核标记',
  model       VARCHAR(100) NOT NULL COMMENT '使用的模型名',
  attempts    INT NOT NULL DEFAULT 1 COMMENT '解析重试次数',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============ 测试数据（不少于 8 条）============

-- 会话测试数据（2 条会话）
INSERT INTO chat_sessions (id, title, created_at) VALUES
(1, 'RAG 检索原理咨询', NOW()),
(2, '退货政策咨询',    NOW());

-- 消息测试数据（6 条）
INSERT INTO chat_messages (session_id, role, content, created_at) VALUES
(1, 'user', '什么是检索增强生成（RAG）？', NOW()),
(1, 'assistant', 'RAG 是检索增强生成的缩写：先将知识库文档切分并向量化入库，提问时先检索最相关的若干片段，拼装进提示词再交由大模型生成回答，使回答基于私有知识并可标注引用来源。', NOW()),
(1, 'user', '为什么需要先检索再生成？', NOW()),
(1, 'assistant', '因为大模型的知识存在截止时间且不含企业私有数据，直接提问容易产生幻觉；先检索可以把真实依据注入上下文，让回答有据可查。', NOW()),
(2, 'user', '商品签收后几天内可以退货？', NOW()),
(2, 'assistant', '根据公司售后政策，普通商品自签收之日起 7 天内可无理由退货，食品与定制类商品除外。', NOW());

-- 知识库文档测试数据（2 个，模拟已入库状态；实际向量由上传接口生成）
INSERT INTO kb_documents (id, filename, original_name, size, ext, status, chunk_count, created_at) VALUES
(1, 'demo-1.txt', '售后政策.txt', 512,  '.txt', 'ready', 3, NOW()),
(2, 'demo-2.txt', '产品说明书.txt', 1024, '.txt', 'ready', 5, NOW());

-- 评论分析记录测试数据（6 条）
INSERT INTO analyze_records (comment, sentiment, confidence, aspects, entities, summary, need_review, model, attempts, created_at) VALUES
('这个品牌的酸奶味道很浓，包装也严实，就是物流慢了两天。', 'positive', 0.88, '["口味","包装","物流"]', '[{"name":"酸奶","type":"product"}]', '整体满意，物流较慢。', 0, 'deepseek-ai/DeepSeek-V4-Flash', 1, NOW()),
('客服态度差，问了三遍才回复，商品描述和实物不符，再也不买了。', 'negative', 0.95, '["服务","质量"]', '[]', '服务差，货不对板。', 0, 'deepseek-ai/DeepSeek-V4-Flash', 1, NOW()),
('手机拍照效果超出预期，电池也很耐用，性价比很高。', 'positive', 0.92, '["性能","价格"]', '[{"name":"手机","type":"product"}]', '拍照与续航优秀，性价比高。', 0, 'deepseek-ai/DeepSeek-V4-Flash', 1, NOW()),
('东西一般般，能用但是没什么惊喜。', 'neutral', 0.71, '["质量"]', '[]', '评价中性，无突出优缺点。', 0, 'deepseek-ai/DeepSeek-V4-Flash', 1, NOW()),
('发货速度飞快，第二天就到了，但是盒子瘪了一角。', 'positive', 0.66, '["物流","包装"]', '[]', '物流快，包装有瑕疵。', 0, 'deepseek-ai/DeepSeek-V4-Flash', 2, NOW()),
('感觉还行吧，说不清楚好坏。', 'neutral', 0.42, '[]', '[]', '语义模糊，建议人工复核。', 1, 'deepseek-ai/DeepSeek-V4-Flash', 1, NOW());
