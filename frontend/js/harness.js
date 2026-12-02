// frontend/js/harness.js —— 商业评论情感分析页逻辑：调用结构化输出接口并渲染结果
const commentInput = document.getElementById('commentInput');
const analyzeBtn = document.getElementById('analyzeBtn');
const errorTip = document.getElementById('errorTip');
const resultArea = document.getElementById('resultArea');
const recordList = document.getElementById('recordList');

const DEMO_COMMENT = 'UP主剪辑太强了，节奏紧凑不拖沓，就是更新太慢，一周一更等得好辛苦。';

// 示例评论：点击填入输入框
document.getElementById('demoChips').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (chip) {
    commentInput.value = chip.dataset.c;
    commentInput.focus();
  }
});

const SENTIMENT_TEXT = { positive: '好评 positive', neutral: '中评 neutral', negative: '差评 negative' };

function renderResult(data) {
  document.getElementById('rSentiment').textContent = SENTIMENT_TEXT[data.sentiment] || data.sentiment;
  document.getElementById('rSentiment').className = 'value sentiment-' + data.sentiment;
  document.getElementById('rConfidence').textContent = (data.confidence * 100).toFixed(1) + '%';
  document.getElementById('rConfBar').style.width = Math.round(data.confidence * 100) + '%';
  document.getElementById('rAspects').textContent = data.aspects.length ? data.aspects.join('、') : '（无）';
  document.getElementById('rEntities').textContent = data.entities.length
    ? data.entities.map((e) => `${e.name}（${e.type}）`).join('、')
    : '（无）';
  document.getElementById('rSummary').innerHTML =
    esc(data.summary) + (data.need_review ? '<span class="review-flag">需人工复核</span>' : '');
  document.getElementById('rMeta').textContent =
    `第 ${data.attempts} 次调用通过校验 · 模型输出 ${data._fallback ? '为兜底结果' : '已通过字段与类型校验'}`;
  document.getElementById('rJson').textContent = JSON.stringify(
    {
      sentiment: data.sentiment, confidence: data.confidence, aspects: data.aspects,
      entities: data.entities, summary: data.summary, need_review: data.need_review
    }, null, 2);
  resultArea.style.display = 'block';
}

async function analyze() {
  const comment = commentInput.value.trim();
  errorTip.style.display = 'none';
  resultArea.style.display = 'none';
  if (!comment) {
    errorTip.textContent = '评论不能为空';
    errorTip.style.display = 'block';
    return;
  }
  analyzeBtn.disabled = true;
  analyzeBtn.textContent = '分析中…';
  try {
    const res = await api('/api/harness/analyze', { method: 'POST', body: { comment } });
    if (res.code !== 0) {
      errorTip.textContent = res.msg;
      errorTip.style.display = 'block';
      return;
    }
    renderResult(res.data);
    loadRecords();
  } catch (err) {
    console.error('[异常]', err);
    errorTip.textContent = '请求失败：' + err.message;
    errorTip.style.display = 'block';
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = '开始分析';
  }
}

analyzeBtn.addEventListener('click', analyze);

// ---------- 历史记录 ----------
async function loadRecords() {
  const res = await api('/api/harness/records');
  if (res.code !== 0 || !res.data.length) {
    recordList.innerHTML = '<p class="hint">暂无记录（需要数据库连接）</p>';
    return;
  }
  recordList.innerHTML = res.data.map((r) => `
    <div class="record-item">
      <div class="comment">${esc(r.comment)}</div>
      <div class="tags">
        <span class="badge sentiment-${esc(r.sentiment)}">${SENTIMENT_TEXT[r.sentiment] || r.sentiment}</span>
        置信度 ${(r.confidence * 100).toFixed(0)}%
        ${r.need_review ? '<span class="review-flag">需复核</span>' : ''}
        · ${esc(r.summary)}
      </div>
    </div>`).join('');
}

loadRecords();
