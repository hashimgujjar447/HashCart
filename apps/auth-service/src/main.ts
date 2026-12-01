import 'dotenv/config';
import express, { urlencoded } from 'express';
import http from 'http';
import cors from 'cors';

import { errorMiddleware } from '../../../packages/error-handler/error-middleware';
import { corsOriginValidator } from '../../../packages/utils/cors';
import cookieParser from 'cookie-parser';
import authRouter from './routes/auth.route';
import chatRouter from './routes/chat.route';
import notificationRouter from './routes/notification.route';
import { initSocket } from './socket';
import { connectRedis } from '../../../packages/redis/redis';
import swaggerUi from 'swagger-ui-express';
import swaggerDocument from './swagger-output.json';

const app = express();

app.use(
  cors({
    origin: corsOriginValidator,
    allowedHeaders: ['Authorization', 'Content-Type'],
    credentials: true,
  }),
);

app.use(express.json({ limit: '50mb' }));
app.use(urlencoded({ limit: '50mb', extended: true }));
app.use(cookieParser());

app.get('/api-auth-health', (req, res) => {
  res.json({ message: 'Auth service is healthy' });
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

app.get('/docs-json', (req, res) => {
  res.json(swaggerDocument);
});

app.use('/notifications', notificationRouter);
app.use('/chat', chatRouter);
app.use('/', authRouter);

app.get('/', (req, res) => {
  res.send({ message: 'Welcome to auth-service!' });
});

app.use(errorMiddleware);

const port = process.env.PORT || 6001;

const startServer = async () => {
  try {
    await connectRedis();
    console.log('Connected to Redis in auth-service');

    const server = http.createServer(app);
    initSocket(server);

    server.listen(port, () => {
      console.log(`Listening at http://localhost:${port}`);
      console.log(
        `Swagger docs available at http://localhost:${port}/api-docs`,
      );
    });
    server.on('error', console.error);
  } catch (error) {
    console.error('Failed to connect to Redis:', error);
    process.exit(1);
  }
};

startServer();
