import { Router } from 'express';
import { aiRateLimiter } from '../../middlewares/rateLimiter.js';
import { validate } from '../../middlewares/validate.js';
import { aiRecommendController } from './ai.controller.js';
import { aiRecommendSchema } from './ai.validation.js';
const router = Router();
router.post('/recommend', aiRateLimiter, validate({ body: aiRecommendSchema }), aiRecommendController);
export const aiRoutes = router;
