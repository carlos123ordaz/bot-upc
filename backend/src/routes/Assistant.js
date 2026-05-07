const express = require("express");
const multer = require("multer");
const { entrenarAsistente, obtenerAsistentes, obtenerAsistentePorCursoCarrera, eliminarAsistente } = require("../controllers/TrainingController");
const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 50 * 1024 * 1024, 
    },
    fileFilter: (req, file, cb) => {
        if (file.mimetype === "application/pdf") {
            cb(null, true);
        } else {
            cb(new Error("Solo se permiten archivos PDF"), false);
        }
    },
});




router.get("/asistentes", obtenerAsistentes);
router.get("/asistentes/:curso/:carrera", obtenerAsistentePorCursoCarrera);
router.post(
    "/entrenar",
    upload.array("archivos", 10), 
    entrenarAsistente
);

router.delete("/asistentes/:curso/:carrera", eliminarAsistente);

router.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({
                success: false,
                error: "El archivo es demasiado grande. Máximo 50MB por archivo.",
            });
        }
        if (error.code === "LIMIT_FILE_COUNT") {
            return res.status(400).json({
                success: false,
                error: "Demasiados archivos. Máximo 10 archivos.",
            });
        }
        return res.status(400).json({
            success: false,
            error: error.message,
        });
    }
    next(error);
});

module.exports = router;