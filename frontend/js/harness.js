// frontend/js/harness.js —— B站评论情感分析页逻辑：分析 / 结果渲染 / 历史记录
const els = {
  input: document.getElementById('commentInput'),
  analyzeBtn: document.getElementById('analyzeBtn'),
  fillDemoBtn: document.getElementById('fillDemoBtn'),
  error: document.getElementById('analyzeError'),
  resultCard: document.getElementById('resultCard'),
  rSentiment: document.getElementById('rSentiment'),
  rConfidence: document.getElementById('rConfidence'),
  confBar: document.getElementById('confBar'),
  rAspects: document.getElementById('rAspects'),
  rEntities: document.getElementById('rEntities'),
  rSummary: document.getElementById('rSummary'),
  jsonView: document.getElementById('jsonView'),
  recordList: document.getElementById('recordList'),
  chips: document.getElementById('demoChips')
};

const SENTIMENT_TEXT = { positive: '😊 正面 positive', negative: '😡 负面 negative', neutral: '😐 中性 neutral' };
const DEMO_COMMENT = 'UP主剪辑太强了，节奏紧凑不拖沓，就是更新太慢，一周一更等得好辛苦。';

// ---------- 分析 ----------
async function analyze() {
  els.error.style.display = 'none';
  const comment = els.input.value.trim();
  if (!comment) {
    els.error.textContent = '请输入要分析的B站评论';
    els.error.style.display = 'block';
    return;
  }
  els.analyzeBtn.disabled = true;
  els.analyzeBtn.textContent = '分析中…';
  try {
    const r = await api('/harness/analyze', { method: 'POST', body: { comment } });
    renderResult(r);
    loadRecords();
    toast(r.need_review ? '分析完成（已标记人工复核）' : '分析完成');
  } catch (e) {
    els.error.textContent = e.message;
    els.error.style.display = 'block';
  } finally {
    els.analyzeBtn.disabled = false;
    els.analyzeBtn.textContent = '🚀 开始分析';
  }
}

function renderResult(r) {
  els.resultCard.style.display = 'block';
  els.rSentiment.textContent = SENTIMENT_TEXT[r.sentiment] || r.sentiment;
  els.rSentiment.className = 'value sentiment-' + (r.sentiment || 'neutral');
  if (r.need_review) {
    const flag = document.createElement('span');
    flag.className = 'review-flag';
    flag.textContent = '⚠️ 待人工复核';
    els.rSentiment.appendChild(flag);
  }
  const conf = Number(r.confidence) || 0;
  els.rConfidence.textContent = conf.toFixed(2);
  els.confBar.style.width = Math.round(conf * 100) + '%';
  els.rAspects.textContent = (r.aspects && r.aspects.length) ? r.aspects.join('、') : '（无）';
  els.rEntities.textContent = (r.entities && r.entities.length)
    ? r.entities.map((x) => `${x.name}（${x.type}）`).join('、')
    : '（无）';
  els.rSummary.textContent = r.summary || '-';
  const view = { ...r };
  delete view.attempts;
  els.jsonView.textContent = JSON.stringify(view, null, 2)
    + (r.attempts ? `\n\n// 解析尝试次数：${r.attempts}` : '');
  els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------- 历史记录 ----------
async function loadRecords() {
  try {
    const rows = await api('/harness/records');
    if (rows.length === 0) {
      els.recordList.innerHTML = '<div class="hint">暂无记录。</div>';
      return;
    }
    els.recordList.innerHTML = rows.map((rec) => {
      const aspects = parseJsonField(rec.aspects);
      const entities = parseJsonField(rec.entities);
      return `<div class="record-item">
        <div class="comment">${esc(rec.comment)}</div>
        <div class="tags">
          <span class="badge ${esc(rec.sentiment)}">${SENTIMENT_TEXT[rec.sentiment] || rec.sentiment}</span>
          <span>置信度 ${Number(rec.confidence || 0).toFixed(2)}</span>
          ${aspects.length ? `<span>· ${esc(aspects.join('/'))}</span>` : ''}
          ${entities.length ? `<span>· 实体：${esc(entities.map((x) => x.name).join('、'))}</span>` : ''}
          ${rec.need_review ? '<span class="review-flag">待复核</span>' : ''}
          <span style="margin-left:auto">${esc((rec.created_at || '').slice(0, 19))}</span>
        </div>
      </div>`;
    }).join('');
  } catch (e) {
    els.recordList.innerHTML = `<div class="hint">记录加载失败：${esc(e.message)}</div>`;
  }
}

// ---------- 事件 ----------
els.analyzeBtn.onclick = analyze;
els.fillDemoBtn.onclick = () => { els.input.value = DEMO_COMMENT; };
els.input.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) analyze();
});
els.chips.querySelectorAll('.chip').forEach((chip) => {
  chip.onclick = () => { els.input.value = chip.dataset.c; analyze(); };
});

loadRecords();
