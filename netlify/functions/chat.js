exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json'
  };
  const send = (reply) => ({ statusCode: 200, headers, body: JSON.stringify({ reply }) });
  const quiet = 'Something went quiet on my side. Please try again in a moment.';

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ reply: 'Method not allowed.' }) };
  }

  try {
    const { system, history } = JSON.parse(event.body || '{}');

    // Remove hidden spaces, line breaks and quote marks that phones add when pasting
    const clean = (v) => String(v || '').split('').filter(c => c.trim() !== '' && c !== '"' && c !== "'").join('');
    const key = clean(process.env.GEMINI_API_KEY);
    let wanted = clean(process.env.GEMINI_MODEL).toLowerCase();
    if (wanted.startsWith('models/')) wanted = wanted.slice(7);

    if (!key) {
      console.error('GEMINI_API_KEY is missing');
      return send(quiet);
    }

    const models = [wanted, 'gemini-flash-latest', 'gemini-2.5-flash']
      .filter((m, i, a) => m && a.indexOf(m) === i);

    const contents = (history || []).slice(-20).map((m) => ({
      role: m.role === 'model' ? 'model' : 'user',
      parts: [{ text: String(m.text || '').slice(0, 4000) }]
    }));

    for (const model of models) {
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: String(system || '').slice(0, 12000) }] },
          contents,
          generationConfig: { temperature: 0.8, maxOutputTokens: 2048 }
        })
      });

      const raw = await res.text();
      let data = {};
      try { data = JSON.parse(raw); } catch (e) {}

      if (res.ok) {
        const parts = (((data.candidates || [])[0] || {}).content || {}).parts || [];
        const reply = parts.map((p) => p.text || '').join('').trim();
        return send(reply || 'Let us pause a moment. Tell me a little more.');
      }

      if (res.status === 429) {
        return send('Many people are speaking with me right now. Please give me a minute and try again.');
      }

      console.error(model + ': ' + ((data.error && data.error.message) || res.status));
    }

    return send(quiet);
  } catch (e) {
    console.error(e.message);
    return send(quiet);
  }
};
