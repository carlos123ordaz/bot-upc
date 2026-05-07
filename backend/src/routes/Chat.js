const express = require('express');
const { preguntarAlAssistant, healthCheck } = require('../controllers/Chat');
const {
    listConversations,
    getConversation,
    createConversation,
    deleteConversation,
    saveFeedback,
} = require('../controllers/ConversationController');

const router = express.Router();

// Core chat
router.post('/preguntar', preguntarAlAssistant);
router.get('/health', healthCheck);

// Conversation CRUD
router.get('/conversations', listConversations);
router.post('/conversations', createConversation);
router.get('/conversations/:id', getConversation);
router.delete('/conversations/:id', deleteConversation);
router.patch('/conversations/:id/feedback', saveFeedback);

module.exports = router;