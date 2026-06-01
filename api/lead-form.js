const HUBSPOT_PORTAL_ID = '21510907';
const HUBSPOT_FORM_ID = 'dd7b3b85-ab67-4c70-afa4-6fff65193c48';
const HUBSPOT_SUBMIT_URL = `https://api.hsforms.com/submissions/v3/integration/submit/${HUBSPOT_PORTAL_ID}/${HUBSPOT_FORM_ID}`;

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

function getCookie(cookieHeader, name) {
  const cookies = String(cookieHeader || '').split(';');
  for (const cookie of cookies) {
    const [rawKey, ...rawValue] = cookie.trim().split('=');
    if (rawKey === name) {
      try {
        return decodeURIComponent(rawValue.join('='));
      } catch (err) {
        return rawValue.join('=');
      }
    }
  }
  return '';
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

  const context = {};
  const hutk = typeof body.hutk === 'string' ? body.hutk.trim() : getCookie(req.headers.cookie, 'hubspotutk');
  const pageName = typeof body.pageName === 'string' ? body.pageName.trim() : '';
  const pageUri = typeof body.pageUri === 'string' ? body.pageUri.trim() : '';
  const forwardedFor = typeof req.headers['x-forwarded-for'] === 'string'
    ? req.headers['x-forwarded-for'].split(',')[0].trim()
    : '';

  if (hutk) context.hutk = hutk;
  if (pageName) context.pageName = pageName;
  if (pageUri) context.pageUri = pageUri;
  if (forwardedFor) context.ipAddress = forwardedFor;

  const hubspotPayload = {
    fields: [
      {
        objectTypeId: '0-1',
        name: 'email',
        value: email
      }
    ]
  };

  if (Object.keys(context).length) hubspotPayload.context = context;

  try {
    const upstream = await fetch(HUBSPOT_SUBMIT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(hubspotPayload)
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
