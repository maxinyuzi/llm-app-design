// frontend/js/common.js —— 公共请求封装：fetch 包装 + 统一响应解包
const API = '/api';

// 统一请求：返回 data，失败抛出带提示信息的 Error
async function api(path, { method = 'GET', body, formData } = {}) {
  const opts = { method };
  if (formData) {
    opts.body = formData; // 上传文件：浏览器自动设置 multipart 边界
  } else if (body !== undefined) {
    opts.headers = { 'Content-Type': 'application/json' };
    opts.body = JSON.stringify(body);
  }
  const resp = await fetch(API + path, opts);
  const json = await resp.json().catch(() => ({ code: -1, msg: '响应不是合法 JSON' }));
  if (json.code !== 0) {
    const err = new Error(json.msg || ('HTTP ' + resp.status));
    err.code = json.code;
    throw err;
  }
  return json.data;
}

// 把响应中 JSON 字符串字段安全解析为数组
function parseJsonField(v, fallback = []) {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') {
    try { return JSON.parse(v); } catch (e) { return fallback; }
  }
  return fallback;
}

// 极简 Toast 提示
function toast(msg, isError = false) {
  let el = document.getElementById('__toast');
  if (!el) {
    el = document.createElement('div');
    el.id = '__toast';
    el.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:9999;' +
      'padding:10px 22px;border-radius:24px;color:#fff;font-size:13px;box-shadow:0 6px 20px rgba(0,0,0,.2);' +
      'transition:opacity .3s;opacity:0;pointer-events:none;';
    document.body.appendChild(el);
  }
  el.style.background = isError ? '#f25d8e' : '#2ac864';
  el.textContent = msg;
  el.style.opacity = '1';
  clearTimeout(el.__timer);
  el.__timer = setTimeout(() => { el.style.opacity = '0'; }, 2600);
}

// HTML 转义，防止注入
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
