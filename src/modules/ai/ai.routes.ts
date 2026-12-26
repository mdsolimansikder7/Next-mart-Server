import { Router } from 'express';
import { aiRateLimiter } from '../../middlewares/rateLimiter';
import { validate } from '../../middlewares/validate';
import { aiRecommendController } from './ai.controller';
import { aiRecommendSchema } from './ai.validation';

const router = Router();

router.post('/recommend', aiRateLimiter, validate({ body: aiRecommendSchema }), aiRecommendController);

export const aiRoutes = router;
