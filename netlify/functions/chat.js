exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ reply: 'Method not allowed.' }) };
  }

  try {
    const { system, history } = JSON.parse(event.body || '{}');
    const key = process.env.GEMINI_API_KEY;
    const model = String(process.env.GEMINI_MODEL || '').trim().replace(/["']/g, '').replace(/^models\//, '').toLowerCase();

    if (!key || !model) {
      return { statusCode: 500, headers, body: JSON.stringify({ reply: 'The guide is not fully set up yet.' }) };
    }

    const recent = (history || []).slice(-20);
    const contents = recent.map(m => ({
      role: m.role === 'model' ? 'model' : 'user',
      parts: [{ text: String(m.text || '').slice(0, 4000) }]
    }));

    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: String(system || '').slice(0, 12000) }] },
        contents,
        generationConfig: { temperature: 0.8, maxOutputTokens: 500 }
      })
    });

    const data = await res.json();

    if (!res.ok) {
      const busy = res.status === 429;
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ reply: busy
          ? 'Many people are speaking with me right now. Please give me a minute and try again.'
          : 'DEBUG: ' + ((data.error && data.error.message) || res.status) })
      };
    }

    const reply = (((data.candidates || [])[0] || {}).content || {}).parts
      ? data.candidates[0].content.parts.map(p => p.text || '').join('').trim()
      : '';

    return { statusCode: 200, headers, body: JSON.stringify({ reply: reply || 'Let us pause a moment. Tell me a little more.' }) };
  } catch (e) {
    return { statusCode: 200, headers, body: JSON.stringify({ reply: 'Something went quiet on my side. Please try again.' }) };
  }
};
