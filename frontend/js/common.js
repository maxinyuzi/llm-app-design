// frontend/js/common.js —— 全站公共工具：统一请求封装与控制台留证
// 页面中所有请求与响应的数据均输出到浏览器控制台，便于观察发送给大模型的内容与返回结果

const API_BASE = ''; // 同源部署，前端页面由 express.static 托管

// 统一请求封装：自动打印请求体与响应体，解析统一响应格式
async function api(path, { method = 'GET', body = null, formData = null } = {}) {
  const options = { method, headers: {} };
  if (formData) {
    options.body = formData; // 上传文件使用 FormData，不手动设置 Content-Type
  } else if (body !== null) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  console.log(`[请求] ${method} ${path}`, body || formData || '');
  const resp = await fetch(API_BASE + path, options);
  const json = await resp.json();
  console.log(`[响应] ${method} ${path}`, json);
  return json;
}

// 渲染简易 Markdown（加粗、行内代码），避免引入第三方库
function renderInline(text) {
  return text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

// HTML 转义
function esc(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
