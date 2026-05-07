// test_rest.js
const fs = require("fs");
const path = require("path");
const axios = require("axios");
const FormData = require("form-data");

const API_BASE = "https://api.openai.com/v1";
const API_KEY = '';
if (!API_KEY) {
  console.error("Setea la variable de entorno OPENAI_API_KEY antes de correr este script.");
  process.exit(1);
}

const axiosAuth = axios.create({
  baseURL: API_BASE,
  headers: {
    Authorization: `Bearer ${API_KEY}`,
    "OpenAI-Beta": "assistants=v2",
  },
  timeout: 120000,
});

async function uploadFile(filePath) {
  const fd = new FormData();
  fd.append("file", fs.createReadStream(filePath));
  fd.append("purpose", "assistants");
  const headers = fd.getHeaders();
  const res = await axiosAuth.post("/files", fd, { headers });
  return res.data;
}
async function createVectorStore(name) {
  const res = await axiosAuth.post("/vector_stores", { name });
  return res.data;
}

async function addFileToVectorStore(vectorStoreId, fileId) {
  const res = await axiosAuth.post(`/vector_stores/${vectorStoreId}/files`, {
    file_id: fileId,
  });
  return res.data;
}

async function createAssistant(name, model, vectorStoreId) {
  const payload = {
    name,
    instructions: "Responde preguntas sobre cursos, trámites y reglamentos de la universidad usando los documentos subidos.",
    model,
    tools: [{ type: "file_search" }],
    tool_resources: {
      file_search: {
        vector_store_ids: [vectorStoreId],
      },
    },
  };
  const res = await axiosAuth.post("/assistants", payload);
  return res.data;
}


(async () => {
  try {
    const filesDir = path.join(__dirname, "files");
    const filesToUpload = fs
      .readdirSync(filesDir)
      .filter(f => f.endsWith(".pdf"))
      .map(f => path.join(filesDir, f));
    const assistantModel = "gpt-4o-mini";
    console.log("1) Subiendo archivos...");
    const uploaded = [];
    for (const fp of filesToUpload) {
      if (!fs.existsSync(fp)) {
        console.warn(`Archivo no encontrado, omitiendo: ${fp}`);
        continue;
      }
      const f = await uploadFile(fp);
      console.log("  Subido:", f.id);
      uploaded.push(f);
    }
    if (uploaded.length === 0) {
      throw new Error("No se subió ningún archivo. Coloca tus PDFs en la carpeta o ajusta filesToUpload.");
    }
    console.log("2) Creando vector store...");
    const vs = await createVectorStore("UniversidadDocs_" + Date.now());
    console.log("  Vector store id:", vs.id);
    console.log("3) Asociando archivos al vector store...");
    for (const f of uploaded) {
      const assoc = await addFileToVectorStore(vs.id, f.id);
      console.log("  Asociado file:", f.id, "=>", assoc.status || assoc);
    }
    console.log("4) Creando Assistant...");
    const assistant = await createAssistant("Asistente Universitario", assistantModel, vs.id);
    console.log("  Assistant creado:", assistant.id);
  } catch (err) {
    console.error("ERROR:", err.response ? err.response.data || err.response.statusText : err.message);
  }
})();
