import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Relatórios — Dashboard Summary (E2E)', () => {
  let app: INestApplication;
  let accessToken: string;
  let businessWsId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@caixaos.local', password: 'caixaos123' })
      .expect(200);

    accessToken = loginRes.body.accessToken;
    businessWsId = loginRes.body.workspaces.find(
      (w: any) => w.type === 'BUSINESS',
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns structured summary for BUSINESS and CONSOLIDATED scopes', async () => {
    const pjRes = await request(app.getHttpServer())
      .get(`/api/v1/dashboard/summary?workspaceId=${businessWsId}&month=2026-12&months=6`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(pjRes.body.scope).toBe('BUSINESS');
    expect(pjRes.body.cashflowSeries).toHaveLength(6);
    expect(pjRes.body.projection30_60_90).toHaveLength(3);
    expect(Array.isArray(pjRes.body.expensesByCategory)).toBe(true);
    expect(Array.isArray(pjRes.body.accountBalances)).toBe(true);

    const consolidatedRes = await request(app.getHttpServer())
      .get('/api/v1/dashboard/summary?workspaceId=CONSOLIDATED&month=2026-12&months=12')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(consolidatedRes.body.scope).toBe('CONSOLIDATED');
    expect(consolidatedRes.body.cashflowSeries).toHaveLength(12);
  });
});
