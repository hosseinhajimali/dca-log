// Environment checks that must pass before the server is allowed to start.

// Secrets that have appeared in this public repository. Anyone can sign valid
// tokens with them, so they are rejected whatever their length.
const PUBLIC_JWT_SECRETS = new Set([
  'lif_is_too_short',
  'dev_secret_change_in_production',
  'change_this_to_a_long_random_secret_before_production',
  'your_long_random_secret',
]);

const MIN_JWT_SECRET_LENGTH = 32;

export const CLIENT_ORIGIN = (process.env.CLIENT_ORIGIN || 'http://localhost:3000').replace(/\/+$/, '');

export function configProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  const isProduction = env.NODE_ENV === 'production';
  const localMode = env.LOCAL_MODE === 'true';

  // Single-user development keeps working with the example values.
  if (!isProduction && localMode) return [];

  const problems: string[] = [];
  const secret = env.JWT_SECRET ?? '';

  if (secret.length < MIN_JWT_SECRET_LENGTH || PUBLIC_JWT_SECRETS.has(secret)) {
    problems.push(
      `JWT_SECRET must be a private random string of at least ${MIN_JWT_SECRET_LENGTH} characters. ` +
      'Generate one with: openssl rand -hex 32'
    );
  }

  if (isProduction && localMode && env.ALLOW_LOCAL_MODE_IN_PRODUCTION !== 'true') {
    problems.push(
      'LOCAL_MODE=true disables login for everyone who can reach this server. Set LOCAL_MODE=false, ' +
      'or set ALLOW_LOCAL_MODE_IN_PRODUCTION=true if the server is only reachable by you.'
    );
  }

  if (isProduction && !localMode && !env.CLIENT_ORIGIN) {
    problems.push('CLIENT_ORIGIN must be set to the public URL of the web app, e.g. https://app.example.com');
  }

  return problems;
}

// TRUST_PROXY is the number of reverse proxies in front of the server. Without
// it, every visitor behind a proxy shares one IP and one rate limit.
export function trustProxySetting(raw: string | undefined): number | string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  return /^\d+$/.test(value) ? Number(value) : value;
}
