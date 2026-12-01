import { Response } from 'express';

export const setCookie = (res: Response, name: string, value: string) => {
  const isSecure = process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === 'true'
    : process.env.NODE_ENV === 'production';

  const sameSite =
    (process.env.COOKIE_SAME_SITE as 'lax' | 'strict' | 'none') || 'lax';

  res.cookie(name, value, {
    httpOnly: true,
    secure: isSecure,
    sameSite,
    path: '/',
    maxAge: 14 * 24 * 60 * 60 * 1000, // 14 days
  });
};
