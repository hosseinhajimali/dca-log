import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { runPublicSimulation, PUBLIC_ASSETS } from '../controllers/publicSimulatorController';

const router = Router();

// No login and large responses, so cap each visitor.
router.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many simulations, please try again later' },
}));

// No auth, fully public
router.get('/', runPublicSimulation);

// Return the list of supported assets so the frontend doesn't hardcode it
router.get('/assets', (_req, res) => {
  res.json({
    success: true,
    data: Object.entries(PUBLIC_ASSETS).map(([symbol, name]) => ({ symbol, name })),
  });
});

export default router;
