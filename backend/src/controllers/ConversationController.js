const Conversation = require('../models/Conversation');

const listConversations = async (req, res) => {
    try {
        const { userId } = req.query;
        if (!userId) return res.status(400).json({ success: false, error: 'userId requerido' });

        const conversations = await Conversation.find({ userId })
            .select('title preview messageCount threadId updatedAt createdAt')
            .sort({ updatedAt: -1 })
            .limit(100);

        return res.json({ success: true, conversations });
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
};

const getConversation = async (req, res) => {
    try {
        const { id } = req.params;
        const { userId } = req.query;

        const conv = await Conversation.findOne({ _id: id, userId });
        if (!conv) return res.status(404).json({ success: false, error: 'Conversación no encontrada' });

        return res.json({ success: true, conversation: conv });
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
};

const createConversation = async (req, res) => {
    try {
        const { userId, title, threadId } = req.body;
        if (!userId) return res.status(400).json({ success: false, error: 'userId requerido' });

        const conv = await Conversation.create({ userId, title, threadId });
        return res.status(201).json({ success: true, conversation: conv });
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
};

const deleteConversation = async (req, res) => {
    try {
        const { id } = req.params;
        const { userId } = req.query;

        const result = await Conversation.deleteOne({ _id: id, userId });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, error: 'Conversación no encontrada' });
        }

        return res.json({ success: true });
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
};

const saveFeedback = async (req, res) => {
    try {
        const { id } = req.params;
        const { messageId, rating, userId } = req.body;

        const conv = await Conversation.findOne({ _id: id, userId });
        if (!conv) return res.status(404).json({ success: false, error: 'Conversación no encontrada' });

        const msg = conv.messages.id(messageId);
        if (msg) {
            msg.feedback = rating;
            await conv.save();
        }

        return res.json({ success: true });
    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
};

module.exports = {
    listConversations,
    getConversation,
    createConversation,
    deleteConversation,
    saveFeedback,
};
