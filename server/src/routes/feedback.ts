import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth';
import { createFeedback } from '../controllers/feedbackController';

const router = Router();

// Each message notifies every admin.
const feedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many messages, please try again later' },
});

router.post('/', feedbackLimiter, requireAuth, createFeedback);

export default router;
