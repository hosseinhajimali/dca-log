import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import passport from './services/passport';
import { router } from './routes';
import { errorHandler } from './middleware/errorHandler';
import { startCronJobs } from './services/cronService';
import { CLIENT_ORIGIN, configProblems, trustProxySetting } from './lib/config';
import { isTrustedHost, listenHost } from './lib/hosts';
import { LOCAL_MODE } from './lib/localMode';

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
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (LOCAL_MODE && !isTrustedHost(req.headers.host ?? '')) {
    res.status(403).json({ success: false, error: 'Untrusted host' });
    return;
  }
  next();
});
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

const HOST = listenHost();

const onListen = () => {
  console.log(`\n🚀 DCAlog server running on http://localhost:${PORT}`);
  console.log(`   Environment: ${process.env.NODE_ENV || 'development'}\n`);
  startCronJobs();
};

if (HOST) app.listen(Number(PORT), HOST, onListen);
else app.listen(PORT, onListen);

export default app;
