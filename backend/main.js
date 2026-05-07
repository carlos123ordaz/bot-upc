const axios = require("axios");

const API_KEY = ""; // tu API key
const API_BASE = "https://api.openai.com/v1";

const axiosAuth = axios.create({
  baseURL: API_BASE,
  headers: {
    Authorization: `Bearer ${API_KEY}`,
    "OpenAI-Beta": "assistants=v2", 
  },
});

const ASSISTANT_ID = "asst_auYf2oS5xiFkTOpWy6Vfe9MM";

async function preguntarAlAssistant(pregunta) {
  const thread = await axiosAuth.post("/threads", {});
  const threadId = thread.data.id;
  console.log("Thread:", threadId);
  await axiosAuth.post(`/threads/${threadId}/messages`, {
    role: "user",
    content: pregunta,
  });

  let run = await axiosAuth.post(`/threads/${threadId}/runs`, {
    assistant_id: ASSISTANT_ID,
  });
  let runId = run.data.id;

  let status = run.data.status;
  while (status === "queued" || status === "in_progress") {
    await new Promise((r) => setTimeout(r, 2000));
    run = await axiosAuth.get(`/threads/${threadId}/runs/${runId}`);
    status = run.data.status;
    console.log("Estado:", status);
  }

  const mensajes = await axiosAuth.get(`/threads/${threadId}/messages`);
  const respuestas = mensajes.data.data.filter((m) => m.role === "assistant");

  console.log("---- Respuesta ----");
  for (const r of respuestas) {
    console.log(r.content[0].text.value);
  }
}

preguntarAlAssistant("¿Cómo se presentan los datos en la elaboración de un árticulo cientifico?")
  .catch(console.error);
