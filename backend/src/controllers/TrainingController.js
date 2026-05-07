const axios = require("axios");
const FormData = require("form-data");
const Assistant = require("../models/Assistant");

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


const uploadFile = async (fileBuffer, filename) => {
    const fd = new FormData();
    fd.append("file", fileBuffer, filename);
    fd.append("purpose", "assistants");
    
    const headers = fd.getHeaders();
    const res = await axiosAuth.post("/files", fd, { headers });
    return res.data;
};

const createVectorStore = async (name) => {
    const res = await axiosAuth.post("/vector_stores", { name });
    return res.data;
};


const addFileToVectorStore = async (vectorStoreId, fileId) => {
    const res = await axiosAuth.post(`/vector_stores/${vectorStoreId}/files`, {
        file_id: fileId,
    });
    return res.data;
};


const createAssistant = async (name, model, vectorStoreId) => {
    const payload = {
        name,
        instructions: "Responde preguntas sobre cursos, trámites y reglamentos de la universidad usando los documentos subidos. Responde en formato Markdown legible, claro y estructurado.",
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
};


const entrenarAsistente = async (req, res) => {
    try {
        const { curso, carrera, userEmail } = req.body;

        if (!curso || !carrera) {
            return res.status(400).json({ 
                success: false, 
                error: "Curso y carrera son requeridos." 
            });
        }

        if (!userEmail) {
            return res.status(400).json({ 
                success: false, 
                error: "Email de usuario requerido." 
            });
        }

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ 
                success: false, 
                error: "Debes subir al menos un archivo PDF." 
            });
        }

        console.log(`📚 Iniciando entrenamiento para ${curso} - ${carrera}`);
        console.log(`👤 Usuario: ${userEmail}`);
        const existingAssistant = await Assistant.findOne({ curso, carrera, activo: true });
        
        if (existingAssistant) {
            existingAssistant.activo = false;
            await existingAssistant.save();
            console.log(`⚠️ Asistente anterior desactivado: ${existingAssistant.assistantId}`);
        }

        console.log("1️⃣ Subiendo archivos...");
        const uploadedFiles = [];
        for (const file of req.files) {
            if (!file.originalname.toLowerCase().endsWith('.pdf')) {
                continue;
            }
            const uploaded = await uploadFile(file.buffer, file.originalname);
            console.log(`   ✅ Subido: ${file.originalname} (${uploaded.id})`);
            uploadedFiles.push({
                fileId: uploaded.id,
                filename: file.originalname,
            });
        }

        if (uploadedFiles.length === 0) {
            return res.status(400).json({ 
                success: false, 
                error: "No se encontraron archivos PDF válidos." 
            });
        }

        console.log("2️⃣ Creando vector store...");
        const vectorStoreName = `${curso}_${carrera}_${Date.now()}`;
        const vectorStore = await createVectorStore(vectorStoreName);
        console.log(`   ✅ Vector store creado: ${vectorStore.id}`);
        console.log("3️⃣ Asociando archivos al vector store...");
        for (const file of uploadedFiles) {
            await addFileToVectorStore(vectorStore.id, file.fileId);
            console.log(`   ✅ Archivo ${file.fileId} asociado`);
        }

        console.log("4️⃣ Creando asistente...");
        const assistantName = `Asistente ${curso} - ${carrera}`;
        const assistant = await createAssistant(
            assistantName,
            "gpt-4o-mini",
            vectorStore.id
        );
        console.log(`   ✅ Asistente creado: ${assistant.id}`);
        console.log("5️⃣ Guardando en base de datos...");
        const newAssistant = new Assistant({
            curso,
            carrera,
            assistantId: assistant.id,
            vectorStoreId: vectorStore.id,
            archivos: uploadedFiles,
            createdBy: userEmail,
            model: "gpt-4o-mini",
            activo: true,
        });

        await newAssistant.save();
        console.log("   ✅ Guardado en MongoDB");

        console.log("✅ Entrenamiento completado exitosamente");

        return res.status(200).json({
            success: true,
            message: "Asistente entrenado exitosamente",
            data: {
                assistantId: assistant.id,
                vectorStoreId: vectorStore.id,
                curso,
                carrera,
                archivos: uploadedFiles,
                createdAt: newAssistant.createdAt,
            },
        });

    } catch (error) {
        console.error("❌ Error en entrenarAsistente:", error.response?.data || error.message);
        
        return res.status(500).json({
            success: false,
            error: "Error al entrenar el asistente",
            details: process.env.NODE_ENV === "development" ? error.message : undefined,
        });
    }
};

const obtenerAsistentes = async (req, res) => {
    try {
        const asistentes = await Assistant.find({ activo: true })
            .select('-__v')
            .sort({ curso: 1, carrera: 1 });
        const grouped = asistentes.reduce((acc, asistente) => {
            if (!acc[asistente.curso]) {
                acc[asistente.curso] = {};
            }
            acc[asistente.curso][asistente.carrera] = {
                assistantId: asistente.assistantId,
                vectorStoreId: asistente.vectorStoreId,
                archivos: asistente.archivos,
                createdBy: asistente.createdBy,
                createdAt: asistente.createdAt,
                updatedAt: asistente.updatedAt,
            };
            return acc;
        }, {});

        return res.status(200).json({
            success: true,
            asistentes: grouped,
            total: asistentes.length,
        });

    } catch (error) {
        console.error("❌ Error en obtenerAsistentes:", error.message);
        return res.status(500).json({
            success: false,
            error: "Error al obtener asistentes",
        });
    }
};

const obtenerAsistentePorCursoCarrera = async (req, res) => {
    try {
        const { curso, carrera } = req.params;

        const asistente = await Assistant.findOne({ 
            curso, 
            carrera, 
            activo: true 
        }).select('-__v');

        if (!asistente) {
            return res.status(404).json({
                success: false,
                error: "Asistente no encontrado para este curso y carrera",
            });
        }

        return res.status(200).json({
            success: true,
            asistente: {
                assistantId: asistente.assistantId,
                vectorStoreId: asistente.vectorStoreId,
                curso: asistente.curso,
                carrera: asistente.carrera,
                archivos: asistente.archivos,
                createdBy: asistente.createdBy,
                createdAt: asistente.createdAt,
                updatedAt: asistente.updatedAt,
            },
        });

    } catch (error) {
        console.error("❌ Error en obtenerAsistentePorCursoCarrera:", error.message);
        return res.status(500).json({
            success: false,
            error: "Error al obtener el asistente",
        });
    }
};

const eliminarAsistente = async (req, res) => {
    try {
        const { curso, carrera } = req.params;
        const { userEmail } = req.body;

        const asistente = await Assistant.findOne({ 
            curso, 
            carrera, 
            activo: true 
        });

        if (!asistente) {
            return res.status(404).json({
                success: false,
                error: "Asistente no encontrado",
            });
        }

        asistente.activo = false;
        await asistente.save();

        console.log(`🗑️ Asistente desactivado: ${asistente.assistantId} por ${userEmail}`);

        return res.status(200).json({
            success: true,
            message: "Asistente eliminado exitosamente",
        });

    } catch (error) {
        console.error("❌ Error en eliminarAsistente:", error.message);
        return res.status(500).json({
            success: false,
            error: "Error al eliminar el asistente",
        });
    }
};

module.exports = {
    entrenarAsistente,
    obtenerAsistentes,
    obtenerAsistentePorCursoCarrera,
    eliminarAsistente,
};