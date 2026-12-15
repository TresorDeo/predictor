import express from 'express';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));

app.post('/api/foot-analyze', async (req, res) => {
  try {
    const { prompt } = req.body;

    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt manquant ou invalide.' });
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.LLM_API_KEY;
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

    if (!apiKey) {
      return res.status(501).json({
        error: 'Configure GEMINI_API_KEY dans tes variables d’environnement.'
      });
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    let response;
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: prompt }]
              }
            ]
          }),
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (response.status !== 503 || attempt === maxAttempts) {
        break;
      }

      await new Promise((r) => setTimeout(r, 800 * attempt));
    }

    if (!response.ok) {
      const details = await response.text();
      console.error('Gemini API error:', response.status, details);
      return res.status(502).json({
        error: 'Erreur renvoyée par l’API Gemini.',
        details
      });
    }

    const data = await response.json();
    const parts = data?.candidates?.[0]?.content?.parts ?? [];
    const text =
      parts
        .map((p) => p.text)
        .filter(Boolean)
        .join('\n')
        .trim() || 'Réponse reçue mais texte vide.';

    return res.json({ text });
  } catch (err) {
    console.error('Server error:', err);
    return res.status(500).json({
      error:
        err.name === 'AbortError'
          ? 'Délai dépassé (15s) en contactant Gemini.'
          : 'Erreur interne du serveur.',
      details: err.message
    });
  }
});

app.listen(PORT, () => {
  console.log(`Predictor Desk actif sur http://localhost:${PORT}`);
});