import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Fase 1 — Auth, Workspaces & Cadastros (E2E)', () => {
  let app: INestApplication;
  let accessToken: string;
  let refreshToken: string;
  let businessWsId: string;
  let personalWsId: string;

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('authenticates seeded user, refreshes token, and enforces auth guard', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@caixaos.local', password: 'caixaos123' })
      .expect(200);

    expect(loginRes.body.accessToken).toBeDefined();
    expect(loginRes.body.refreshToken).toBeDefined();
    expect(loginRes.body.workspaces).toHaveLength(2);

    accessToken = loginRes.body.accessToken;
    refreshToken = loginRes.body.refreshToken;
    businessWsId = loginRes.body.workspaces.find(
      (w: any) => w.type === 'BUSINESS',
    ).id;
    personalWsId = loginRes.body.workspaces.find(
      (w: any) => w.type === 'PERSONAL',
    ).id;

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(meRes.body.email).toBe('admin@caixaos.local');
    expect(meRes.body.passwordHash).toBeUndefined();

    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(200);

    expect(refreshRes.body.accessToken).toBeDefined();
    accessToken = refreshRes.body.accessToken;
  });

  it('enforces integer cents and workspace isolation on Accounts CRUD', async () => {
    // Float monetary value must be rejected by ValidationPipe (@IsInt)
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${businessWsId}/accounts`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Conta Inválida',
        type: 'CHECKING',
        initialBalance: 150.5,
      })
      .expect(400);

    const created = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${businessWsId}/accounts`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Inter PJ E2E',
        type: 'CHECKING',
        initialBalance: 250000,
      })
      .expect(201);

    const accountId = created.body.id;
    expect(created.body.initialBalance).toBe(250000);

    // Must not be accessible through PERSONAL workspace
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${personalWsId}/accounts/${accountId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Cross Workspace Attack' })
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${businessWsId}/accounts/${accountId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Inter PJ Atualizada', initialBalance: 300000 })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${businessWsId}/accounts/${accountId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
  });

  it('supports Categories and Contacts CRUD with filters', async () => {
    const cat = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${businessWsId}/categories`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Cloud E2E', type: 'EXPENSE', color: '#06B6D4' })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${businessWsId}/categories/${cat.body.id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const contact = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${businessWsId}/contacts`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: 'Cliente E2E Ltda',
        role: 'CLIENT',
        email: 'contato@e2e.com',
        pixKey: '00.000.000/0001-00',
      })
      .expect(201);

    const searchRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${businessWsId}/contacts?role=CLIENT&search=E2E`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(
      searchRes.body.some((c: any) => c.id === contact.body.id),
    ).toBe(true);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${businessWsId}/contacts/${contact.body.id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
  });
});
