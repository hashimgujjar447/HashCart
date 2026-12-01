export const resolveRuntimeUrl = (
  configuredUrl: string | undefined,
  fallbackPort: number,
): string => {
  const fallback = `http://localhost:${fallbackPort}`;
  const raw = configuredUrl?.trim() || fallback;

  if (typeof window === 'undefined') {
    return raw;
  }

  try {
    const parsed = new URL(raw);
    const pageHost = window.location.hostname;
    if (
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      pageHost &&
      pageHost !== 'localhost' &&
      pageHost !== '127.0.0.1'
    ) {
      parsed.hostname = pageHost;
      return parsed.origin;
    }
  } catch {
    // Preserve raw URL if parsing fails
  }

  return raw;
};

export const getServerUrl = (): string =>
  resolveRuntimeUrl(process.env.NEXT_PUBLIC_SERVER_URL, 8080);

export const getSocketUrl = (): string =>
  resolveRuntimeUrl(process.env.NEXT_PUBLIC_SOCKET_URL, 6001);

export const getSellerUrl = (): string =>
  resolveRuntimeUrl(process.env.NEXT_PUBLIC_SELLER_URL, 3001);
