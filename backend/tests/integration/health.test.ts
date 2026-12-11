import request from 'supertest';
import { createApp } from '../../src/presentation/app';

describe('GET /api/health', () => {
  it('returns 200 OK with service health metadata', async () => {
    const app = createApp();

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        status: 'ok',
        service: 'eventease-backend',
      }),
    );
    expect(typeof response.body.timestamp).toBe('string');
  });
});
