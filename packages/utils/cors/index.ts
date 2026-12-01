const DEFAULT_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:3002',
];

// Matches local loopback and RFC1918 LAN IPv4 addresses on local dev ports
const PRIVATE_LAN_ORIGIN_RE =
  /^https?:\/\/(localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}):(3000|3001|3002|8080)$/;

export const getConfiguredCorsOrigins = (): string[] =>
  process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : DEFAULT_DEV_ORIGINS;

export const corsOriginValidator = (
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
): void => {
  if (!origin) {
    callback(null, true);
    return;
  }

  if (getConfiguredCorsOrigins().includes(origin)) {
    callback(null, true);
    return;
  }

  if (
    process.env.NODE_ENV !== 'production' &&
    PRIVATE_LAN_ORIGIN_RE.test(origin)
  ) {
    callback(null, true);
    return;
  }

  callback(null, false);
};
