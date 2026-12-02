// frontend/js/rag.js —— RAG 知识库问答页逻辑：文件上传/列表/删除 + 问答与引用来源
const chatBox = document.getElementById('chatBox');
const questionInput = document.getElementById('questionInput');
const askBtn = document.getElementById('askBtn');
const fileInput = document.getElementById('fileInput');
const uploadBtn = document.getElementById('uploadBtn');
const uploadHint = document.getElementById('uploadHint');
const docList = document.getElementById('docList');
const errorTip = document.getElementById('errorTip');

// ---------- 知识库文件管理 ----------
function renderStats(docs) {
  document.getElementById('statDocs').textContent = docs.length;
  document.getElementById('statChunks').textContent = docs.reduce((s, d) => s + (d.chunk_count || 0), 0);
}

async function loadDocs() {
  const res = await api('/api/rag/documents');
  if (res.code !== 0) {
    docList.innerHTML = '<p class="hint">' + esc(res.msg) + '</p>';
    return;
  }
  renderStats(res.data);
  if (res.data.length === 0) {
    docList.innerHTML = '<p class="hint">暂无文件，请上传 TXT / MD / PDF 文件。</p>';
    return;
  }
  docList.innerHTML = res.data.map((d) => `
    <div class="doc-item">
      <span class="name" title="${esc(d.name)}">${esc(d.name)}</span>
      <span class="meta">${d.chunk_count}段</span>
      <span class="badge ${esc(d.status)}">${esc(d.status)}</span>
      <button class="btn btn-danger btn-sm" data-del="${d.id}">删除</button>
    </div>`).join('');
}

docList.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-del]');
  if (!btn) return;
  if (!confirm('确认删除该文件及其全部片段？')) return;
  const res = await api('/api/rag/documents/' + btn.dataset.del, { method: 'DELETE' });
  if (res.code !== 0) showError(res.msg);
  loadDocs();
});

uploadBtn.addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  if (!file) return;
  uploadHint.textContent = '正在上传并解析：' + file.name;
  uploadBtn.disabled = true;
  const fd = new FormData();
  fd.append('file', file);
  const res = await api('/api/rag/upload', { method: 'POST', formData: fd });
  uploadBtn.disabled = false;
  fileInput.value = '';
  if (res.code === 0) {
    uploadHint.textContent = '✔ ' + res.msg;
    loadDocs();
  } else {
    uploadHint.textContent = '';
    showError(res.msg);
  }
});

// ---------- 问答 ----------
function addMsg(role, html, cls = '') {
  const div = document.createElement('div');
  div.className = 'msg ' + role + (cls ? ' ' + cls : '');
  div.innerHTML = '<div class="bubble">' + html + '</div>';
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
  return div;
}

function showError(msg) {
  errorTip.textContent = msg;
  errorTip.style.display = 'block';
}

async function ask() {
  const question = questionInput.value.trim();
  errorTip.style.display = 'none';
  if (!question) return showError('问题不能为空');
  questionInput.value = '';
  askBtn.disabled = true;
  addMsg('user', esc(question));
  const loading = addMsg('ai', '正在检索知识库并生成回答…', 'loading');
  try {
    const res = await api('/api/rag/ask', { method: 'POST', body: { question } });
    loading.remove();
    if (res.code !== 0) {
      addMsg('ai', '⚠ ' + esc(res.msg));
      return;
    }
    const sourcesHtml = res.data.sources && res.data.sources.length
      ? '<div class="sources">引用来源：<ul>' +
        res.data.sources.map((s) =>
          `<li>${esc(s.docName)} 第${s.seq}段（相似度 ${s.score}）：${esc(s.excerpt)}…</li>`
        ).join('') + '</ul></div>'
      : '';
    addMsg('ai', renderInline(res.data.answer) + sourcesHtml);
  } catch (err) {
    loading.remove();
    console.error('[异常]', err);
    addMsg('ai', '⚠ 请求失败：' + esc(err.message));
  } finally {
    askBtn.disabled = false;
  }
}

askBtn.addEventListener('click', ask);

// 示例问题：点击填入输入框
document.getElementById('sampleChips').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (chip) {
    questionInput.value = chip.dataset.q;
    questionInput.focus();
  }
});

questionInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    ask();
  }
});

loadDocs();
