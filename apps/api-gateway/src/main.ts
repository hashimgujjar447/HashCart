import express, { urlencoded } from 'express';
import * as path from 'path';
import cors from 'cors';
import proxy from 'express-http-proxy';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { errorMiddleware } from '../../../packages/error-handler/error-middleware';
import { corsOriginValidator } from '../../../packages/utils/cors';
import cookieParser from 'cookie-parser';

const app = express();

const AUTH_SERVICE_URL =
  process.env.AUTH_SERVICE_URL || 'http://localhost:6001';
const PRODUCT_SERVICE_URL =
  process.env.PRODUCT_SERVICE_URL || 'http://localhost:6002';
const ORDER_SERVICE_URL =
  process.env.ORDER_SERVICE_URL || 'http://localhost:6004';

app.use(
  cors({
    origin: corsOriginValidator,
    allowedHeaders: ['Authorization', 'Content-Type'],
    credentials: true,
  }),
);

app.use(morgan('dev'));
app.use(express.json({ limit: '50mb' }));
app.use(urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());

app.set('trust proxy', 1);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: (req: any) => (req.user ? 1000 : 100),
  message: { error: 'Too many requests please try again later!' },
  standardHeaders: true,
  legacyHeaders: true,
  keyGenerator: (req: any) => req.ip,
});

app.use(limiter);

app.use('/assets', express.static(path.join(__dirname, 'assets')));

app.get('/api-gateway-health', (req, res) => {
  res.send({ message: 'Welcome to api-gateway!' });
});

app.use('/auth', proxy(AUTH_SERVICE_URL, { limit: '50mb' }));
app.use('/product', proxy(PRODUCT_SERVICE_URL, { limit: '50mb' }));
app.use('/shop', proxy(AUTH_SERVICE_URL, { limit: '50mb' }));
app.use('/order', proxy(ORDER_SERVICE_URL, { limit: '50mb' }));
app.use(
  '/chat',
  proxy(AUTH_SERVICE_URL, {
    limit: '50mb',
    proxyReqPathResolver: (req) => `/chat${req.url}`,
  }),
);
app.use(
  '/notifications',
  proxy(AUTH_SERVICE_URL, {
    limit: '50mb',
    proxyReqPathResolver: (req) => `/notifications${req.url}`,
  }),
);

app.use(errorMiddleware);

const port = Number(process.env.PORT) || 8080;

const startServer = async () => {
  try {
    const server = app.listen(port, () => {
      console.log(`API Gateway listening at http://localhost:${port}`);
    });

    server.on('error', console.error);
  } catch (error) {
    console.error('Failed to start API Gateway:', error);
    process.exit(1);
  }
};

startServer();
