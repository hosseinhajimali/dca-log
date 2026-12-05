import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import passport from './services/passport';
import { router } from './routes';
import { errorHandler } from './middleware/errorHandler';
import { startCronJobs } from './services/cronService';
import { CLIENT_ORIGIN, configProblems, trustProxySetting } from './lib/config';

const problems = configProblems();
if (problems.length) {
  console.error(`\nRefusing to start:\n${problems.map((p) => `  - ${p}`).join('\n')}\n`);
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3001;

const trustProxy = trustProxySetting(process.env.TRUST_PROXY);
if (trustProxy !== undefined) app.set('trust proxy', trustProxy);

// Middleware
app.use(cors({ origin: CLIENT_ORIGIN, credentials: true }));
// Backup routes parse their own, larger bodies after checking the token.
const parseJson = express.json();
app.use((req, res, next) => (req.path.startsWith('/api/backup/') ? next() : parseJson(req, res, next)));
app.use(express.urlencoded({ extended: true }));

// Passport (no sessions, JWT only)
app.use(passport.initialize());

// API Routes
app.use('/api', router);

// Error handler (must be last)
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`\n🚀 DCAlog server running on http://localhost:${PORT}`);
  console.log(`   Environment: ${process.env.NODE_ENV || 'development'}\n`);
  startCronJobs();
});

export default app;
