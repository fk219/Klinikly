import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Express } from 'express';
import { AppointmentModel } from '../db/models/Appointment.js';
import { AvailabilityRuleModel } from '../db/models/AvailabilityRule.js';
import { AvailabilitySlotModel } from '../db/models/AvailabilitySlot.js';
import { DoctorModel } from '../db/models/Doctor.js';
import { HospitalModel } from '../db/models/Hospital.js';
import { HospitalAdminModel } from '../db/models/HospitalAdmin.js';
import { UserModel } from '../db/models/User.js';

let mongo: MongoMemoryServer;
let app: Express;

const future = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

const makeHospital = async (name = 'Coverage Hospital', slug = 'coverage-hospital') =>
  HospitalModel.create({ name, slug, status: 'active' });

const makeAdmin = async (hospitalId: mongoose.Types.ObjectId) => {
  const { createAccessToken } = await import('../auth/tokens.js');
  const user = await UserModel.create({
    email: `admin-${hospitalId.toString()}@example.com`,
    passwordHash: 'hash',
    name: 'Hospital Admin',
    role: 'hospital_admin'
  });
  await HospitalAdminModel.create({ hospitalId, userId: user._id });
  return {
    user,
    token: createAccessToken({ userId: user._id.toString(), role: 'hospital_admin' })
  };
};

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri();
  process.env.MONGODB_URI = uri;
  process.env.JWT_ACCESS_SECRET = 'c'.repeat(32);
  process.env.JWT_REFRESH_SECRET = 'd'.repeat(32);

  const mod = await import('../app.js');
  app = mod.createApp();
  await mongoose.connect(uri);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await mongoose.connection.db?.dropDatabase();
  await Promise.all([
    AppointmentModel.syncIndexes(),
    AvailabilityRuleModel.syncIndexes(),
    AvailabilitySlotModel.syncIndexes(),
    DoctorModel.syncIndexes(),
    HospitalModel.syncIndexes(),
    HospitalAdminModel.syncIndexes(),
    UserModel.syncIndexes()
  ]);
});

describe('coverage: public routes', () => {
  it('reports health and readiness', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.data.ok).toBe(true);

    const ready = await request(app).get('/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data.database).toBe('up');
  });

  it('lists, searches, and reads hospitals', async () => {
    const hospital = await makeHospital('City Care', 'city-care');

    const list = await request(app).get('/hospitals?limit=10');
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(1);

    const search = await request(app).get('/hospitals?query=City');
    expect(search.status).toBe(200);

    const detail = await request(app).get(`/hospitals/${hospital._id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.slug).toBe('city-care');

    expect((await request(app).get('/hospitals/not-an-id')).status).toBe(404);
    expect((await request(app).get(`/hospitals/${new mongoose.Types.ObjectId()}`)).status).toBe(404);
  });

  it('filters doctors and validates availability queries', async () => {
    const hospital = await makeHospital();
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr Coverage',
      specialty: 'Cardiology',
      bio: 'Bio',
      consultationFee: 100,
      rating: 4.8,
      active: true
    });

    const list = await request(app).get('/doctors?specialty=Cardiology&limit=5');
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(1);

    const byHospital = await request(app).get(`/doctors?hospitalId=${hospital._id}`);
    expect(byHospital.status).toBe(200);

    const detail = await request(app).get(`/doctors/${doctor._id}`);
    expect(detail.status).toBe(200);

    expect((await request(app).get('/doctors/not-an-id')).status).toBe(404);
    expect(
      (await request(app).get(`/doctors/${doctor._id}/availability?from=bad&to=bad`)).status
    ).toBe(400);
    expect(
      (
        await request(app).get(
          `/doctors/${new mongoose.Types.ObjectId()}/availability?from=2026-01-01&to=2026-01-02`
        )
      ).status
    ).toBe(404);
  });
});

describe('coverage: auth lifecycle', () => {
  it('registers, rotates, revokes, logs out, and rejects bad credentials', async () => {
    const agent = request.agent(app);
    const email = 'coverage-auth@example.com';

    const registered = await agent
      .post('/auth/register')
      .send({ email, password: 'Password123!', name: 'Coverage' });
    expect(registered.status).toBe(200);
    expect(registered.body.data.user.email).toBe(email);
    const originalCookie = String(registered.headers['set-cookie']?.[0] || '').split(';')[0];

    const duplicate = await request(app)
      .post('/auth/register')
      .send({ email, password: 'Password123!', name: 'Coverage' });
    expect(duplicate.status).toBe(409);

    const refreshed = await agent.post('/auth/refresh').send();
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toEqual(expect.any(String));

    const reused = await request(app).post('/auth/refresh').set('Cookie', originalCookie).send();
    expect(reused.status).toBe(401);

    const login = await request(app)
      .post('/auth/login')
      .send({ email, password: 'Password123!' });
    expect(login.status).toBe(200);

    const badLogin = await request(app)
      .post('/auth/login')
      .send({ email, password: 'wrong-password' });
    expect(badLogin.status).toBe(401);

    const missingUser = await request(app)
      .post('/auth/login')
      .send({ email: 'missing@example.com', password: 'Password123!' });
    expect(missingUser.status).toBe(401);

    const loggedOut = await agent.post('/auth/logout').send();
    expect(loggedOut.status).toBe(200);
    expect((await agent.post('/auth/refresh').send()).status).toBe(401);
  });
});

describe('coverage: hospital admin routes', () => {
  it('returns the admin hospital and forbids patients', async () => {
    const hospital = await makeHospital();
    const { token } = await makeAdmin(hospital._id);
    const { createAccessToken } = await import('../auth/tokens.js');
    const patient = await UserModel.create({
      email: 'patient-admin-gate@example.com',
      passwordHash: 'hash',
      name: 'Patient',
      role: 'patient'
    });

    const forbidden = await request(app)
      .get('/admin/hospital')
      .set('Authorization', `Bearer ${createAccessToken({ userId: patient._id.toString(), role: 'patient' })}`);
    expect(forbidden.status).toBe(403);

    const response = await request(app)
      .get('/admin/hospital')
      .set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(hospital._id.toString());
  });

  it('creates and updates doctors inside the hospital', async () => {
    const hospital = await makeHospital();
    const other = await makeHospital('Other Hospital', 'other-hospital');
    const { token } = await makeAdmin(hospital._id);

    const created = await request(app)
      .post('/admin/doctors')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Dr Admin',
        specialty: 'Neurology',
        bio: 'Board certified.',
        consultationFee: 200,
        experience: 8
      });
    expect(created.status).toBe(201);
    const doctorId = created.body.data.id as string;

    const updated = await request(app)
      .patch(`/admin/doctors/${doctorId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ consultationFee: 250, active: true, avatarUrl: '' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.consultationFee).toBe(250);

    const list = await request(app)
      .get('/admin/doctors')
      .set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(1);

    expect(
      (await request(app).patch(`/admin/doctors/${new mongoose.Types.ObjectId()}`).set('Authorization', `Bearer ${token}`).send({ active: false })).status
    ).toBe(404);
    expect(
      (await request(app).get('/admin/doctors').set('Authorization', `Bearer ${await makeAdmin(other._id).then((admin) => admin.token)}`)).status
    ).toBe(200);
  });

  it('writes rules, generates slots, blocks, lists, and deletes them', async () => {
    const hospital = await makeHospital();
    const { token } = await makeAdmin(hospital._id);
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr Slots',
      specialty: 'Dermatology',
      bio: 'Bio',
      consultationFee: 120,
      rating: 4.7,
      active: true
    });

    const rule = await request(app)
      .put(`/admin/doctors/${doctor._id}/availability-rules`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        timezone: 'UTC',
        slotDurationMinutes: 30,
        weeklyTemplate: {
          mon: [{ start: '09:00', end: '10:00' }],
          tue: [{ start: '09:00', end: '10:00' }]
        }
      });
    expect(rule.status).toBe(200);

    const generated = await request(app)
      .post(`/admin/doctors/${doctor._id}/slots/generate`)
      .set('Authorization', `Bearer ${token}`)
      .send({ from: '2026-12-07', to: '2026-12-08' });
    expect(generated.status).toBe(200);
    expect(generated.body.data.createdOrKept).toBeGreaterThan(0);

    const manualStart = future(5);
    const manual = await request(app)
      .post(`/admin/doctors/${doctor._id}/slots`)
      .set('Authorization', `Bearer ${token}`)
      .send({ startAt: manualStart.toISOString() });
    expect(manual.status).toBe(200);

    const list = await request(app)
      .get(`/admin/doctors/${doctor._id}/slots`)
      .set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.items.length).toBeGreaterThan(0);

    const blocked = await request(app)
      .post(`/admin/doctors/${doctor._id}/slots/block`)
      .set('Authorization', `Bearer ${token}`)
      .send({ startAt: manualStart.toISOString() });
    expect(blocked.status).toBe(200);

    const slot = await AvailabilitySlotModel.findOne({ doctorId: doctor._id, startAt: manualStart });
    const removed = await request(app)
      .delete(`/admin/slots/${slot?._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(removed.status).toBe(200);

    expect(
      (
        await request(app)
          .put(`/admin/doctors/${new mongoose.Types.ObjectId()}/availability-rules`)
          .set('Authorization', `Bearer ${token}`)
          .send({ timezone: 'UTC', slotDurationMinutes: 30, weeklyTemplate: {} })
      ).status
    ).toBe(404);
  });

  it('cancels and completes appointments scoped to the hospital', async () => {
    const hospital = await makeHospital();
    const other = await makeHospital('Another Hospital', 'another-hospital');
    const { token } = await makeAdmin(hospital._id);
    const patient = await UserModel.create({
      email: 'admin-appt@example.com',
      passwordHash: 'hash',
      name: 'Patient',
      role: 'patient'
    });
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr Appointments',
      specialty: 'Orthopedics',
      bio: 'Bio',
      consultationFee: 150,
      rating: 4.6,
      active: true
    });
    const startAt = future(3);
    const appointment = await AppointmentModel.create({
      hospitalId: hospital._id,
      patientUserId: patient._id,
      doctorId: doctor._id,
      slotStartAt: startAt,
      reason: 'Follow up',
      status: 'scheduled'
    });
    await AvailabilitySlotModel.create({
      hospitalId: hospital._id,
      doctorId: doctor._id,
      startAt,
      status: 'booked',
      source: 'generated'
    });

    const list = await request(app)
      .get(`/admin/appointments?doctorId=${doctor._id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.items).toHaveLength(1);

    const cancelled = await request(app)
      .post(`/admin/appointments/${appointment._id}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancelled.status).toBe(200);

    const second = await AppointmentModel.create({
      hospitalId: hospital._id,
      patientUserId: patient._id,
      doctorId: doctor._id,
      slotStartAt: future(4),
      reason: 'Follow up',
      status: 'scheduled'
    });
    const completed = await request(app)
      .post(`/admin/appointments/${second._id}/complete`)
      .set('Authorization', `Bearer ${token}`);
    expect(completed.status).toBe(200);

    const otherAdmin = await makeAdmin(other._id);
    expect(
      (
        await request(app)
          .post(`/admin/appointments/${second._id}/cancel`)
          .set('Authorization', `Bearer ${otherAdmin.token}`)
      ).status
    ).toBe(404);

    expect(
      (await request(app).get('/admin/appointments?doctorId=not-an-id').set('Authorization', `Bearer ${token}`)).status
    ).toBe(404);
  });
});
