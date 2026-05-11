import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { cors: false });
  app.use(helmet());

  const origins = (process.env.CORS_ORIGINS || 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (origins.includes('*') || origins.includes(origin)) return cb(null, true);
      cb(new Error(`CORS blocked for origin ${origin}`));
    },
    credentials: true,
  });

  // Liveness/readiness probes for cloud platforms (Render, Railway, etc.)
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.get('/healthz', (_req: any, res: any) => res.json({ status: 'ok' }));
  expressApp.get('/', (_req: any, res: any) => res.json({ name: 'inventory-backend', version: '2.0.0', api: '/api' }));

  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.useGlobalFilters(new HttpExceptionFilter());

  const port = parseInt(process.env.PORT || '4000', 10);
  await app.listen(port, '0.0.0.0');
  console.log(`API running on port ${port} (prefix /api)`);
}
bootstrap();
