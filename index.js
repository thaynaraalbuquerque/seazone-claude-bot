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

  if (body.object === "instagram") {
    for (const entry of body.entry) {
      const messaging = entry.messaging;
      if (messaging) {
        for (const event of messaging) {
          if (event.message && event.message.text) {
            const senderId = event.sender.id;
            const mensagem = event.message.text;

            console.log(`Mensagem recebida de ${senderId}: ${mensagem}`);

            try {
              // Chama o Claude
              const claudeRes = await axios.post(
                "https://api.anthropic.com/v1/messages",
                {
                  model: "claude-sonnet-4-20250514",
                  max_tokens: 500,
                  system: "Você é um assistente da Seazone, uma empresa de aluguel de temporada. Responda de forma simpática, objetiva e em português.",
                  messages: [{ role: "user", content: mensagem }],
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

              // Envia resposta ao Instagram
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

              console.log(`Resposta enviada: ${resposta}`);
            } catch (err) {
              console.error("Erro:", err.response?.data || err.message);
            }
          }
        }
      }
    }
  }

  res.sendStatus(200);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor rodando na porta ${PORT}`));
