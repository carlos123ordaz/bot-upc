const { Schema, model } = require('mongoose');

const MessageSchema = new Schema({
    role: { type: String, enum: ['user', 'bot'], required: true },
    content: { type: String, required: true },
    feedback: { type: String, enum: ['up', 'down', null], default: null },
}, { timestamps: true, _id: true });

const ConversationSchema = new Schema({
    userId: { type: String, required: true, index: true },
    title: { type: String, default: 'Nueva conversación' },
    preview: { type: String, default: '' },
    threadId: { type: String, default: null },
    messages: [MessageSchema],
    messageCount: { type: Number, default: 0 },
}, { timestamps: true });

ConversationSchema.index({ userId: 1, updatedAt: -1 });

module.exports = model('Conversation', ConversationSchema);
