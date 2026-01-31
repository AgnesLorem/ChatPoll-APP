import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Enable CORS for frontend
  app.enableCors({
    origin: '*',
    credentials: true,
  });

  const port = process.env.PORT || 3000;
  await app.listen(port);

  console.log('');
  console.log('🚀 ========================================');
  console.log(`🚀 Server is running on: http://localhost:${port}`);
  console.log(`🔌 WebSocket is ready on: ws://localhost:${port}`);
  console.log('🚀 ========================================');
  console.log('');
}

bootstrap();