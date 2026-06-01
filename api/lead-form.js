const UPSTREAM_URL = 'https://scorecard.airops.com/api/lead-form';

function sendJson(res, statusCode, body) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'method_not_allowed' });
    return;
  }

  let body;
  try {
    body = await readBody(req);
  } catch (err) {
    sendJson(res, 400, { error: 'invalid_json' });
    return;
  }

  const email = typeof body.email === 'string' ? body.email.trim() : '';
  if (!email) {
    sendJson(res, 400, { error: 'missing_email' });
    return;
  }

  try {
    const upstream = await fetch(UPSTREAM_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const text = await upstream.text();
    const contentType = upstream.headers.get('content-type') || 'application/json';

    res.statusCode = upstream.status;
    res.setHeader('Content-Type', contentType);
    res.end(text);
  } catch (err) {
    sendJson(res, 502, { error: 'lead_form_upstream_unavailable' });
  }
};
