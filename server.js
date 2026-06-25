// server.js
// Backend simples (Node.js + Express) que recebe as mensagens do chat
// "Next Up" no front-end e repassa para a API do Gemini, usando uma
// chave de API guardada SOMENTE no servidor (nunca exposta ao navegador).

require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();

// Permite receber JSON grande (fotos em base64 podem ser pesadas)
app.use(express.json({ limit: "15mb" }));

// Libera CORS para o seu front-end. Em produção, troque "*" pelo
// domínio real do seu site (ex: "https://meusite.com").
app.use(cors({ origin: "*" }));

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const GEMINI_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

if (!GEMINI_API_KEY) {
  console.warn(
    "[AVISO] Variável de ambiente GEMINI_API_KEY não definida. " +
    "Crie um arquivo .env com GEMINI_API_KEY=sua_chave_aqui"
  );
}

// Rota de saúde, só para checar se o servidor está no ar
app.get("/health", (req, res) => {
  res.json({ ok: true });
});

// Rota principal: o front-end manda { contents, systemInstruction }
// (exatamente como ele já monta hoje) e este endpoint repassa pro Gemini.
app.post("/api/chat", async (req, res) => {
  try {
    if (!GEMINI_API_KEY) {
      return res.status(500).json({
        error: "Servidor sem GEMINI_API_KEY configurada.",
      });
    }

    const { contents, systemInstruction } = req.body;

    if (!Array.isArray(contents) || contents.length === 0) {
      return res.status(400).json({ error: "Campo 'contents' inválido." });
    }

    const geminiResponse = await fetch(GEMINI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents,
        systemInstruction: systemInstruction || undefined,
      }),
    });

    const data = await geminiResponse.json();

    if (!geminiResponse.ok) {
      const msg =
        (data && data.error && data.error.message) ||
        `Erro HTTP ${geminiResponse.status} ao chamar a API do Gemini.`;
      return res.status(geminiResponse.status).json({ error: msg });
    }

    const candidate = data.candidates && data.candidates[0];

    if (!candidate) {
      const blockReason =
        data.promptFeedback && data.promptFeedback.blockReason;
      return res.status(200).json({
        reply: "",
        error: blockReason ? `Bloqueado: ${blockReason}` : "Sem resposta da IA.",
      });
    }

    const parts = candidate.content && candidate.content.parts;
    const textPart = parts && parts.find((p) => typeof p.text === "string");

    return res.json({ reply: textPart ? textPart.text : "" });
  } catch (err) {
    console.error("Erro em /api/chat:", err);
    return res.status(500).json({ error: "Erro interno no servidor." });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Next Up backend rodando em http://localhost:${PORT}`);
});