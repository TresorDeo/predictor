exports.handler = async (event) => {
if (event.httpMethod !== "POST") {
return {
  statusCode: 405,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ error: "Méthode non autorisée." })
};
}

try {
const { prompt } = JSON.parse(event.body || "{}");
if (!prompt || typeof prompt !== "string") {
  return {
    statusCode: 400,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ error: "Le champ prompt est requis." })
  };
}

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
if (!apiKey) {
  return {
    statusCode: 500,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ error: "GEMINI_API_KEY manquante sur Netlify." })
  };
}

const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

let lastErr = null;
for (let attempt = 1; attempt <= 3; attempt++) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }]
      }),
      signal: controller.signal
    });
    clearTimeout(timer);

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      lastErr = new Error(data.error?.message || `Erreur Gemini (${resp.status})`);
      if (resp.status === 429 || resp.status >= 500) continue;
      throw lastErr;
    }

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "";

    if (!text) throw new Error("Réponse vide de Gemini.");

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    };
  } catch (err) {
    clearTimeout(timer);
    lastErr = err;
  }
}

throw lastErr || new Error("Échec après 3 tentatives.");
} catch (err) {
return {
  statusCode: 500,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    error: err?.name === "AbortError" ? "Délai dépassé (15s) avec Gemini." : "Erreur serveur Netlify.",
    details: err?.message || String(err)
  })
};
}
};