import { z } from 'zod';
export const aiRecommendSchema = z.object({
    query: z
        .string()
        .trim()
        .min(3, 'Please describe what you are looking for (at least 3 characters)')
        .max(500, 'Query must be under 500 characters'),
});
const chatHistoryItemSchema = z.object({
    role: z.enum(['user', 'assistant', 'model']),
    content: z.string().trim().min(1).max(1500),
});
export const aiChatSchema = z
    .object({
    message: z.string().trim().min(1, 'Message cannot be empty').max(1500).optional(),
    query: z.string().trim().min(1).max(1500).optional(),
    history: z.array(chatHistoryItemSchema).max(20).optional().default([]),
    messages: z.array(chatHistoryItemSchema).max(20).optional(),
})
    .refine((data) => Boolean(data.message || data.query || (data.messages && data.messages.length > 0)), {
    message: 'Provide a message to chat with the AI assistant',
    path: ['message'],
});
