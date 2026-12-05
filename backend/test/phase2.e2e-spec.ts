import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Fase 2 — Motor Financeiro (E2E)', () => {
  let app: INestApplication;
  let accessToken: string;
  let businessWsId: string;
  let personalWsId: string;
  let pjAccountId: string;
  let pfAccountId: string;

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
    personalWsId = loginRes.body.workspaces.find(
      (w: any) => w.type === 'PERSONAL',
    ).id;

    const pjAcc = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${businessWsId}/accounts`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Conta PJ E2E F2', type: 'CHECKING', initialBalance: 0 })
      .expect(201);
    pjAccountId = pjAcc.body.id;

    const pfAcc = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${personalWsId}/accounts`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Conta PF E2E F2', type: 'CHECKING', initialBalance: 0 })
      .expect(201);
    pfAccountId = pfAcc.body.id;
  });

  afterAll(async () => {
    if (accessToken && pjAccountId) {
      await request(app.getHttpServer())
        .delete(`/api/v1/workspaces/${businessWsId}/accounts/${pjAccountId}`)
        .set('Authorization', `Bearer ${accessToken}`);
    }
    if (accessToken && pfAccountId) {
      await request(app.getHttpServer())
        .delete(`/api/v1/workspaces/${personalWsId}/accounts/${pfAccountId}`)
        .set('Authorization', `Bearer ${accessToken}`);
    }
    await app.close();
  });

  it('creates 3 installments with exact cent division, marks OVERDUE, quick-pays, and cleans up', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${businessWsId}/transactions`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        accountId: pjAccountId,
        type: 'EXPENSE',
        description: 'Licença Anual E2E',
        amountCents: 10000,
        competenceMonth: '2026-01',
        dueDate: '2026-01-31',
        installmentTotal: 3,
        installmentMode: 'DIVIDE_TOTAL',
      })
      .expect(201);

    expect(res.body).toHaveLength(3);
    expect(res.body.map((t: any) => t.amountCents)).toEqual([3334, 3333, 3333]);
    expect(res.body[0].status).toBe('OVERDUE');

    const firstId = res.body[0].id;
    const paidRes = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${businessWsId}/transactions/${firstId}/pay`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ amountCents: 3500, paymentMethod: 'PIX', nfIssued: true })
      .expect(200);

    expect(paidRes.body.status).toBe('PAID');
    expect(paidRes.body.amountCents).toBe(3500);
    expect(paidRes.body.nfIssued).toBe(true);

    for (const tx of res.body) {
      await request(app.getHttpServer())
        .delete(`/api/v1/workspaces/${businessWsId}/transactions/${tx.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
    }
  });

  it('creates paired Pro-labore (PJ EXPENSE + PF INCOME) and deletes pair cleanly', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/transfers/pro-labore')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        businessAccountId: pjAccountId,
        personalAccountId: pfAccountId,
        amountCents: 500000,
        competenceMonth: '2026-12',
        dueDate: '2026-12-05',
        status: 'PAID',
      })
      .expect(201);

    expect(res.body.transferPairId).toBeDefined();
    expect(res.body.businessTransaction.type).toBe('EXPENSE');
    expect(res.body.personalTransaction.type).toBe('INCOME');
    expect(res.body.businessTransaction.transferPairId).toBe(
      res.body.personalTransaction.transferPairId,
    );

    const delRes = await request(app.getHttpServer())
      .delete(
        `/api/v1/workspaces/${businessWsId}/transactions/${res.body.businessTransaction.id}?deletePair=true`,
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(delRes.body.count).toBe(2);
  });
});
