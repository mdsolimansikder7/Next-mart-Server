import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { chatWithAi, getAiStatus, recommendProductsWithAi } from './ai.service.js';
export const aiStatusController = asyncHandler(async (_req, res) => {
    return sendSuccess(res, getAiStatus(), { message: 'AI service status retrieved' });
});
export const aiRecommendController = asyncHandler(async (req, res) => {
    const result = await recommendProductsWithAi(req.body.query);
    return sendSuccess(res, result, { message: 'Recommendations generated successfully' });
});
export const aiChatController = asyncHandler(async (req, res) => {
    let message = req.body.message || req.body.query || '';
    let history = Array.isArray(req.body.history) ? req.body.history : [];
    if (!message && Array.isArray(req.body.messages) && req.body.messages.length > 0) {
        const lastMessage = req.body.messages[req.body.messages.length - 1];
        message = lastMessage.content;
        history = req.body.messages.slice(0, -1);
    }
    const result = await chatWithAi({ message, history });
    return sendSuccess(res, result, { message: 'AI chat response generated' });
});
