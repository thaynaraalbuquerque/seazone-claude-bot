const express = require("express");
const axios = require("axios");

const app = express();
app.use(express.json());

const CLAUDE_API_KEY = process.env.CLAUDE_API_KEY;
const META_TOKEN = process.env.META_TOKEN;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN;

// Verificação do webhook com o Meta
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

// Recebe as mensagens do Instagram
app.post("/webhook", async (req, res) => {
  const body = req.body;

  console.log("Webhook recebido:", JSON.stringify(body, null, 2));

  try {
    const entries = body.entry || [];

    for (const entry of entries) {
      // Formato novo da API do Instagram
      const messaging = entry.messaging || [];
      const changes = entry.changes || [];

      // Tenta pelo campo messaging
      for (const event of messaging) {
        if (event.message && event.message.text && !event.message.is_echo) {
          await processarMensagem(event.sender.id, event.message.text);
        }
      }

      // Tenta pelo campo changes
      for (const change of changes) {
        const value = change.value || {};
        const msgs = value.messages || [];
        for (const msg of msgs) {
          if (msg.text) {
            await processarMensagem(value.sender?.id || msg.from?.id, msg.text);
          }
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
      `https://graph.facebook.com/v18.0/me/messages`,
      {
        recipient: { id: senderId },
        message: { text: resposta },
      },
      {
        params: { access_token: META_TOKEN },
      }
    );

    console.log("Resposta enviada com sucesso!");
  } catch (err) {
    console.error("Erro ao processar:", err.response?.data || err.message);
  }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));
