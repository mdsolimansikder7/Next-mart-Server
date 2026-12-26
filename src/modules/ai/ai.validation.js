import { z } from 'zod';
export const aiRecommendSchema = z.object({
    query: z
        .string()
        .trim()
        .min(3, 'Please describe what you are looking for (at least 3 characters)')
        .max(500, 'Query must be under 500 characters'),
});
