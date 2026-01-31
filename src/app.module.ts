import { Module } from '@nestjs/common';
import { ChatModule } from './chat/chat.module.js';
import { PrismaService } from './database/prisma.service.js';

@Module({
  imports: [ChatModule],
  providers: [PrismaService],
})
export class AppModule { }