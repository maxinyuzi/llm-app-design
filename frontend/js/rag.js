// frontend/js/rag.js —— RAG 知识库页逻辑：上传 / 列表 / 问答
const els = {
  form: document.getElementById('uploadForm'),
  fileInput: document.getElementById('fileInput'),
  pickBtn: document.getElementById('pickBtn'),
  fileName: document.getElementById('fileName'),
  uploadBtn: document.getElementById('uploadBtn'),
  uploadError: document.getElementById('uploadError'),
  docList: document.getElementById('docList'),
  docCount: document.getElementById('docCount'),
  chunkCount: document.getElementById('chunkCount'),
  chatBox: document.getElementById('chatBox'),
  chips: document.getElementById('sampleChips'),
  questionInput: document.getElementById('questionInput'),
  askBtn: document.getElementById('askBtn'),
  askError: document.getElementById('askError')
};

// ---------- 知识库文档 ----------
async function loadDocuments() {
  try {
    const docs = await api('/rag/documents');
    els.docCount.textContent = docs.length;
    els.chunkCount.textContent = docs.reduce((s, d) => s + (d.chunk_count || 0), 0);
    if (docs.length === 0) {
      els.docList.innerHTML = '<div class="hint">暂无文档，请先上传。</div>';
      return;
    }
    els.docList.innerHTML = docs.map((d) => `
      <div class="doc-item">
        <div style="min-width:0">
          <div class="name" title="${esc(d.name)}">📄 ${esc(d.name)}</div>
          <div class="meta">${(d.size / 1024).toFixed(1)} KB · ${d.chunk_count || 0} 片段</div>
        </div>
        <span class="badge ${esc(d.status)}">${esc(d.status)}</span>
        <button class="btn btn-danger btn-sm" data-del="${d.id}">删除</button>
      </div>`).join('');
    // 事件委托绑定删除
    els.docList.querySelectorAll('[data-del]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm('确认删除该文档及其全部向量片段？')) return;
        try {
          await api('/rag/documents/' + btn.dataset.del, { method: 'DELETE' });
          toast('删除成功');
          loadDocuments();
        } catch (e) { toast(e.message, true); }
      };
    });
  } catch (e) {
    els.docList.innerHTML = `<div class="hint">加载失败：${esc(e.message)}</div>`;
  }
}

// ---------- 上传 ----------
els.pickBtn.onclick = () => els.fileInput.click();
els.fileInput.onchange = () => {
  const f = els.fileInput.files[0];
  els.fileName.textContent = f ? `已选择：${f.name}（${(f.size / 1024).toFixed(1)} KB）` : '尚未选择文件';
};

els.form.onsubmit = async (ev) => {
  ev.preventDefault();
  const f = els.fileInput.files[0];
  els.uploadError.style.display = 'none';
  if (!f) { els.uploadError.textContent = '请先选择文件'; els.uploadError.style.display = 'block'; return; }
  const fd = new FormData();
  fd.append('file', f);
  els.uploadBtn.disabled = true;
  els.uploadBtn.textContent = '上传解析中…';
  try {
    const r = await api('/rag/upload', { method: 'POST', formData: fd });
    toast(r.chunkCount ? `上传成功，已切分 ${r.chunkCount} 个片段并入库` : '上传成功');
    els.form.reset();
    els.fileName.textContent = '尚未选择文件';
    loadDocuments();
  } catch (e) {
    els.uploadError.textContent = e.message;
    els.uploadError.style.display = 'block';
  } finally {
    els.uploadBtn.disabled = false;
    els.uploadBtn.textContent = '⬆️ 上传并向量化入库';
  }
};

// ---------- 问答 ----------
function pushMsg(role, html, cls = '') {
  const div = document.createElement('div');
  div.className = 'msg ' + role + (cls ? ' ' + cls : '');
  div.innerHTML = `<div class="bubble">${html}</div>`;
  els.chatBox.appendChild(div);
  els.chatBox.scrollTop = els.chatBox.scrollHeight;
  return div;
}

async function ask(question) {
  els.askError.style.display = 'none';
  question = (question || '').trim();
  if (!question) { els.askError.textContent = '请输入问题'; els.askError.style.display = 'block'; return; }
  pushMsg('user', esc(question));
  els.questionInput.value = '';
  const loading = pushMsg('ai', '正在检索知识库并生成回答…', 'loading');
  els.askBtn.disabled = true;
  try {
    const r = await api('/rag/ask', { method: 'POST', body: { question } });
    let html = esc(r.answer);
    if (r.sources && r.sources.length) {
      html += `<div class="sources"><b>📎 引用来源（Top-${r.sources.length} 相似片段）</b><ul>` +
        r.sources.map((s) => `<li>${esc(s.docName)} · 片段${s.seq} · 相似度 ${s.score}<br>「${esc(s.excerpt)}…」</li>`).join('') +
        '</ul></div>';
    }
    loading.querySelector('.bubble').innerHTML = html;
  } catch (e) {
    loading.querySelector('.bubble').innerHTML = `⚠️ ${esc(e.message)}`;
    els.askError.textContent = e.message;
    els.askError.style.display = 'block';
  } finally {
    els.askBtn.disabled = false;
    els.chatBox.scrollTop = els.chatBox.scrollHeight;
  }
}

els.askBtn.onclick = () => ask(els.questionInput.value);
els.questionInput.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); ask(els.questionInput.value); }
});
els.chips.querySelectorAll('.chip').forEach((chip) => {
  chip.onclick = () => { els.questionInput.value = chip.dataset.q; ask(chip.dataset.q); };
});

loadDocuments();
