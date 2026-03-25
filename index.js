const express = require("express");
const axios = require("axios");

const app = express();
app.use(express.json());

const CLAUDE_API_KEY = process.env.CLAUDE_API_KEY;
const META_TOKEN = process.env.META_TOKEN;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN;

app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("Webhook verificado!");
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

app.post("/webhook", async (req, res) => {
  const body = req.body;
  console.log("Webhook recebido:", JSON.stringify(body, null, 2));

  try {
    for (const entry of body.entry || []) {
      // Formato 1: entry.messaging (array)
      for (const event of entry.messaging || []) {
        if (event.message && event.message.text && !event.message.is_echo) {
          await processarMensagem(event.sender.id, event.message.text);
        }
      }

      // Formato 2: entry.changes (array com value.message singular)
      for (const change of entry.changes || []) {
        const value = change.value || {};
        if (value.message && value.message.text && value.sender) {
          await processarMensagem(value.sender.id, value.message.text);
        }
      }
    }
  } catch (err) {
    console.error("Erro geral:", err.message);
  }

  res.sendStatus(200);
});

async function processarMensagem(senderId, texto) {
  console.log(`Mensagem de ${senderId}: ${texto}`);
  try {
    const claudeRes = await axios.post(
      "https://api.anthropic.com/v1/messages",
      {
        model: "claude-sonnet-4-20250514",
        max_tokens: 500,
        system: "Você é um assistente da Seazone, uma empresa de aluguel de temporada. Responda de forma simpática, objetiva e em português.",
        messages: [{ role: "user", content: texto }],
      },
      {
        headers: {
          "x-api-key": CLAUDE_API_KEY,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
      }
    );

    const resposta = claudeRes.data.content[0].text;
    console.log(`Resposta do Claude: ${resposta}`);

    await axios.post(
      "https://graph.facebook.com/v18.0/me/messages",
      { recipient: { id: senderId }, message: { text: resposta } },
      { params: { access_token: META_TOKEN } }
    );

    console.log("Resposta enviada com sucesso!");
  } catch (err) {
    console.error("Erro ao processar:", err.response?.data || err.message);
  }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));
