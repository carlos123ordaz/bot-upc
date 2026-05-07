const axios = require("axios");
const Assistant = require("../models/Assistant");
const Conversation = require("../models/Conversation");
const API_KEY = process.env.OPENAI_API_KEY || "";
const API_BASE = "https://api.openai.com/v1";

const axiosAuth = axios.create({
    baseURL: API_BASE,
    headers: {
        Authorization: `Bearer ${API_KEY}`,
        "OpenAI-Beta": "assistants=v2",
    },
    timeout: 120000,
});

const preguntarAlAssistant = async (req, res) => {
    try {
        const {
            pregunta,
            curso,
            carrera,
            threadId: providedThreadId,
            conversationId,
            userId,
        } = req.body;

        if (!pregunta || pregunta.trim() === "") {
            return res.status(400).json({ success: false, error: "La pregunta es requerida." });
        }

        // Find assistant: by curso+carrera if provided, otherwise first active one
        let asistente;
        if (curso && carrera) {
            asistente = await Assistant.findOne({ curso, carrera, activo: true });
        } else {
            asistente = await Assistant.findOne({ activo: true });
        }

        if (!asistente) {
            return res.status(404).json({
                success: false,
                error: "No hay un asistente disponible. Contacta al administrador.",
            });
        }

        const assistantId = asistente.assistantId;
        console.log("📩 Pregunta recibida:", pregunta);
        console.log(`🤖 Asistente: ${assistantId} (${asistente.curso} - ${asistente.carrera})`);

        let threadId = providedThreadId;

        if (!threadId) {
            const threadRes = await axiosAuth.post("/threads", {});
            threadId = threadRes.data.id;
            console.log("🧵 Nuevo thread creado:", threadId);
        } else {
            console.log("♻️ Usando thread existente:", threadId);
        }

        await axiosAuth.post(`/threads/${threadId}/messages`, {
            role: "user",
            content: pregunta,
        });

        let run = await axiosAuth.post(`/threads/${threadId}/runs`, {
            assistant_id: assistantId,
            instructions: "Responde en formato Markdown legible, claro y estructurado.",
        });

        const runId = run.data.id;
        let status = run.data.status;

        let attempts = 0;
        const maxAttempts = 60;

        while (["queued", "in_progress"].includes(status) && attempts < maxAttempts) {
            await new Promise((r) => setTimeout(r, 1000));
            const check = await axiosAuth.get(`/threads/${threadId}/runs/${runId}`);
            status = check.data.status;
            attempts++;
            console.log(`⏳ Estado: ${status} (${attempts}/${maxAttempts})`);
        }

        if (status !== "completed") {
            return res.status(500).json({
                success: false,
                error: "El asistente no pudo procesar la pregunta a tiempo.",
                status,
                threadId,
            });
        }

        const mensajes = await axiosAuth.get(`/threads/${threadId}/messages`);
        const respuestas = mensajes.data.data.filter((m) => m.role === "assistant");

        if (!respuestas.length) {
            return res.status(500).json({
                success: false,
                error: "No se recibió respuesta del asistente.",
                threadId,
            });
        }

        const respuestaTexto = respuestas[0].content[0].text.value.trim();
        console.log("✅ Respuesta lista");

        // Persist to MongoDB
        let conv = null;
        if (userId) {
            try {
                const isNew = !conversationId;

                if (isNew) {
                    conv = await Conversation.create({
                        userId,
                        title: pregunta.slice(0, 60),
                        preview: pregunta,
                        threadId,
                        messages: [
                            { role: 'user', content: pregunta },
                            { role: 'bot', content: respuestaTexto },
                        ],
                        messageCount: 2,
                    });
                } else {
                    conv = await Conversation.findByIdAndUpdate(
                        conversationId,
                        {
                            $push: {
                                messages: {
                                    $each: [
                                        { role: 'user', content: pregunta },
                                        { role: 'bot', content: respuestaTexto },
                                    ],
                                },
                            },
                            $inc: { messageCount: 2 },
                            $set: {
                                preview: pregunta,
                                threadId,
                                updatedAt: new Date(),
                            },
                        },
                        { new: true }
                    );
                }
            } catch (dbErr) {
                console.error("⚠️ Error guardando en MongoDB:", dbErr.message);
            }
        }

        return res.status(200).json({
            success: true,
            respuesta: respuestaTexto,
            threadId,
            conversationId: conv?._id?.toString() || conversationId || null,
            curso: asistente.curso,
            carrera: asistente.carrera,
            assistantId,
            timestamp: new Date().toISOString(),
        });

    } catch (error) {
        console.error("❌ Error:", error.response?.data || error.message);

        if (error.response?.status === 401) {
            return res.status(500).json({ success: false, error: "Error de autenticación con OpenAI" });
        } else if (error.response?.status === 429) {
            return res.status(429).json({ success: false, error: "Límite de API alcanzado. Intenta más tarde." });
        } else {
            return res.status(500).json({
                success: false,
                error: "Error interno del servidor",
                details: process.env.NODE_ENV === "development" ? error.message : undefined,
            });
        }
    }
};

const healthCheck = async (req, res) => {
    try {
        const totalAsistentes = await Assistant.countDocuments({ activo: true });
        return res.status(200).json({
            success: true,
            message: "Servidor funcionando correctamente",
            totalAsistentes,
            timestamp: new Date().toISOString(),
        });
    } catch {
        return res.status(200).json({
            success: true,
            message: "Servidor funcionando correctamente",
            timestamp: new Date().toISOString(),
        });
    }
};

module.exports = { preguntarAlAssistant, healthCheck };
