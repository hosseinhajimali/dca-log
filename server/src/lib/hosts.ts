// DNS rebinding lets a website point its own domain at this machine. In local
// mode there is no login, so only names that cannot be rebound are accepted.
export function isTrustedHost(header: string, extra: string | undefined = process.env.ALLOWED_HOSTS): boolean {
  const name = header.trim().toLowerCase().replace(/:\d+$/, '');
  if (!name) return false;
  const allowed = (extra ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  return (
    !name.includes('.') ||                       // localhost, [::1], LAN machine names
    /^\d{1,3}(\.\d{1,3}){3}$/.test(name) ||       // IPv4 literal
    name.startsWith('[') ||                      // IPv6 literal
    name.endsWith('.localhost') || name.endsWith('.local') || name.endsWith('.ts.net') ||
    allowed.includes(name)
  );
}

// Without login, the server listens on this machine only unless told otherwise.
export function listenHost(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env.HOST?.trim() || (env.LOCAL_MODE === 'true' ? '127.0.0.1' : undefined);
}
