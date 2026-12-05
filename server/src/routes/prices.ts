import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth';
import { getPrices, refreshPrices, getExchangeRates, getFearGreed } from '../controllers/pricesController';

const router = Router();

// Each refresh spends the shared CoinGecko quota.
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many refreshes, please try again later' },
});

router.get('/', requireAuth, getPrices);
router.post('/refresh', refreshLimiter, requireAuth, refreshPrices);
router.get('/exchange-rates', getExchangeRates);
router.get('/fear-greed', getFearGreed);

export default router;
