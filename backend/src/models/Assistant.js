const mongoose = require('mongoose');

const assistantSchema = new mongoose.Schema({
    curso: {
        type: String,
        required: true,
        trim: true,
    },
    carrera: {
        type: String,
        required: true,
        trim: true,
    },
    assistantId: {
        type: String,
        required: true,
        unique: true,
    },
    vectorStoreId: {
        type: String,
        required: true,
    },
    archivos: [{
        fileId: String,
        filename: String,
        uploadedAt: {
            type: Date,
            default: Date.now,
        }
    }],
    createdBy: {
        type: String,
        required: true,
    },
    model: {
        type: String,
        default: 'gpt-4o-mini',
    },
    activo: {
        type: Boolean,
        default: true,
    },
}, {
    timestamps: true,
});

// Índice compuesto para búsquedas rápidas por curso y carrera
assistantSchema.index({ curso: 1, carrera: 1 });

const Assistant = mongoose.model('Assistant', assistantSchema);

module.exports = Assistant;