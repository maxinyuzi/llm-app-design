// backend/utils/response.js —— 统一响应格式 { code, msg, data }
function ok(res, data = null, msg = 'ok') {
  res.json({ code: 0, msg, data });
}

function fail(res, code, msg, httpStatus = 200) {
  res.status(httpStatus).json({ code, msg, data: null });
}

module.exports = { ok, fail };
