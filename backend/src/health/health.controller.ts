import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    const [workspaces, categories] = await Promise.all([
      this.prisma.workspace.count(),
      this.prisma.category.count(),
    ]);

    return {
      status: 'ok',
      service: 'caixaos-backend',
      database: 'connected',
      seedSummary: {
        workspaces,
        categories,
      },
      timestamp: new Date().toISOString(),
    };
  }
}
