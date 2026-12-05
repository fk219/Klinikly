import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import type { Express } from 'express';
import { HospitalModel } from '../db/models/Hospital.js';
import { UserModel } from '../db/models/User.js';
import { DoctorModel } from '../db/models/Doctor.js';
import { AvailabilitySlotModel } from '../db/models/AvailabilitySlot.js';
import { AvailabilityRuleModel } from '../db/models/AvailabilityRule.js';
import { AppointmentModel } from '../db/models/Appointment.js';
import { WaitlistEntryModel } from '../db/models/WaitlistEntry.js';
import { OutboxMessageModel } from '../db/models/OutboxMessage.js';
import { enqueueOutbox, processOutboxBatch } from '../outbox/outbox.service.js';

let mongo: MongoMemoryReplSet;
let app: Express;

beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = mongo.getUri();

  process.env.MONGODB_URI = uri;
  process.env.JWT_ACCESS_SECRET = 'a'.repeat(32);
  process.env.JWT_REFRESH_SECRET = 'b'.repeat(32);

  const mod = await import('../app.js');
  app = mod.createApp();

  await mongoose.connect(uri);
  await Promise.all([
    HospitalModel.syncIndexes(),
    UserModel.syncIndexes(),
    DoctorModel.syncIndexes(),
    AvailabilitySlotModel.syncIndexes(),
    AppointmentModel.syncIndexes(),
    WaitlistEntryModel.syncIndexes(),
    OutboxMessageModel.syncIndexes()
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

beforeEach(async () => {
  await mongoose.connection.db?.dropDatabase();
  await Promise.all([
    HospitalModel.syncIndexes(),
    UserModel.syncIndexes(),
    DoctorModel.syncIndexes(),
    AvailabilitySlotModel.syncIndexes(),
    AppointmentModel.syncIndexes(),
    WaitlistEntryModel.syncIndexes(),
    OutboxMessageModel.syncIndexes()
  ]);
});

describe('appointments', () => {
  it('books a slot atomically under concurrent requests', async () => {
    const { createAccessToken } = await import('../auth/tokens.js');

    const hospital = await HospitalModel.create({ name: 'City Care Hospital', slug: 'city-care', status: 'active' });
    const patient = await UserModel.create({
      email: 'p1@example.com',
      passwordHash: 'hash',
      name: 'Patient',
      role: 'patient'
    });
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr One',
      specialty: 'Cardiology',
      bio: 'Bio',
      consultationFee: 100,
      rating: 4.9,
      active: true
    });

    const startAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await AvailabilityRuleModel.create({
      hospitalId: hospital._id,
      doctorId: doctor._id,
      timezone: 'Asia/Kolkata',
      slotDurationMinutes: 30,
      weeklyTemplate: { mon: [{ start: '09:00', end: '17:00' }] }
    });
    await AvailabilitySlotModel.create({
      hospitalId: hospital._id,
      doctorId: doctor._id,
      startAt,
      status: 'available',
      source: 'generated'
    });

    const token = createAccessToken({ userId: patient._id.toString(), role: 'patient' });

    const attempts = await Promise.all(
      Array.from({ length: 100 }, () =>
        request(app)
          .post('/appointments')
          .set('Authorization', `Bearer ${token}`)
          .send({ doctorId: doctor._id.toString(), slotStartAt: startAt.toISOString(), reason: 'Checkup' })
      )
    );

    const statusCounts = attempts.reduce<Record<number, number>>((counts, response) => {
      counts[response.status] = (counts[response.status] ?? 0) + 1;
      return counts;
    }, {});

    expect(statusCounts[200]).toBe(1);
    expect(statusCounts[409]).toBe(99);
    expect(await AppointmentModel.countDocuments({ doctorId: doctor._id, slotStartAt: startAt })).toBe(1);
    const booked = attempts.find((response) => response.status === 200);
    expect(booked?.body.data.timezone).toBe('Asia/Kolkata');

    const slot = await AvailabilitySlotModel.findOne({ doctorId: doctor._id, startAt });
    expect(slot?.status).toBe('booked');
  }, 30_000);

  it('cancels a scheduled appointment and restores slot availability', async () => {
    const { createAccessToken } = await import('../auth/tokens.js');

    const hospital = await HospitalModel.create({ name: 'City Care Hospital', slug: 'city-care', status: 'active' });
    const patient = await UserModel.create({
      email: 'p1@example.com',
      passwordHash: 'hash',
      name: 'Patient',
      role: 'patient'
    });
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr One',
      specialty: 'Cardiology',
      bio: 'Bio',
      consultationFee: 100,
      rating: 4.9,
      active: true
    });

    const startAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await AvailabilitySlotModel.create({
      hospitalId: hospital._id,
      doctorId: doctor._id,
      startAt,
      status: 'available',
      source: 'generated'
    });

    const token = createAccessToken({ userId: patient._id.toString(), role: 'patient' });

    const book = await request(app)
      .post('/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({ doctorId: doctor._id.toString(), slotStartAt: startAt.toISOString(), reason: 'Checkup' });

    const appointmentId = book.body.data.id as string;

    const cancel = await request(app)
      .post(`/appointments/${appointmentId}/cancel`)
      .set('Authorization', `Bearer ${token}`)
      .send();

    expect(cancel.status).toBe(200);

    const slot = await AvailabilitySlotModel.findOne({ doctorId: doctor._id, startAt });
    expect(slot?.status).toBe('available');
  });

  it('rejects a booking for a time that has already passed', async () => {
    const { createAccessToken } = await import('../auth/tokens.js');

    const hospital = await HospitalModel.create({ name: 'City Care Hospital', slug: 'city-care', status: 'active' });
    const patient = await UserModel.create({
      email: 'past@example.com',
      passwordHash: 'hash',
      name: 'Patient',
      role: 'patient'
    });
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr Past',
      specialty: 'Cardiology',
      bio: 'Bio',
      consultationFee: 100,
      rating: 4.9,
      active: true
    });

    const startAt = new Date(Date.now() - 60 * 60 * 1000);
    await AvailabilitySlotModel.create({
      hospitalId: hospital._id,
      doctorId: doctor._id,
      startAt,
      status: 'available',
      source: 'generated'
    });

    const token = createAccessToken({ userId: patient._id.toString(), role: 'patient' });
    const response = await request(app)
      .post('/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({ doctorId: doctor._id.toString(), slotStartAt: startAt.toISOString(), reason: 'Checkup' });

    expect(response.status).toBe(400);
    expect(await AppointmentModel.countDocuments({ doctorId: doctor._id })).toBe(0);

    const slot = await AvailabilitySlotModel.findOne({ doctorId: doctor._id, startAt });
    expect(slot?.status).toBe('available');
  });

  it('does not expose slots that have already passed', async () => {
    const hospital = await HospitalModel.create({ name: 'City Care Hospital', slug: 'city-care', status: 'active' });
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr Now',
      specialty: 'Neurology',
      bio: 'Bio',
      consultationFee: 150,
      rating: 4.8,
      active: true
    });

    const past = new Date(Date.now() - 60 * 60 * 1000);
    const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await AvailabilitySlotModel.create([
      { hospitalId: hospital._id, doctorId: doctor._id, startAt: past, status: 'available', source: 'generated' },
      { hospitalId: hospital._id, doctorId: doctor._id, startAt: future, status: 'available', source: 'generated' }
    ]);

    const from = new Date().toISOString().slice(0, 10);
    const to = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const response = await request(app).get(
      `/doctors/${doctor._id.toString()}/availability?from=${from}&to=${to}`
    );

    expect(response.status).toBe(200);
    expect(response.body.data.timezone).toBe('UTC');
    const starts = response.body.data.items.map((slot: { startAt: string }) => slot.startAt);
    expect(starts).toContain(future.toISOString());
    expect(starts).not.toContain(past.toISOString());
    const futureItem = response.body.data.items.find(
      (slot: { startAt: string }) => slot.startAt === future.toISOString()
    );
    expect(futureItem.localDate).toBe(future.toISOString().slice(0, 10));
    expect(futureItem.timezone).toBe('UTC');
  });
});


  it('returns the same appointment for a repeated idempotency key', async () => {
    const { createAccessToken } = await import('../auth/tokens.js');

    const hospital = await HospitalModel.create({ name: 'Key Hospital', slug: 'key-hospital', status: 'active' });
    const patient = await UserModel.create({
      email: 'key@example.com',
      passwordHash: 'hash',
      name: 'Key Patient',
      role: 'patient'
    });
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr Key',
      specialty: 'Cardiology',
      bio: 'Bio',
      consultationFee: 100,
      rating: 4.9,
      active: true
    });
    const startAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await AvailabilitySlotModel.create({
      hospitalId: hospital._id,
      doctorId: doctor._id,
      startAt,
      status: 'available',
      source: 'generated'
    });

    const token = createAccessToken({ userId: patient._id.toString(), role: 'patient' });
    const payload = {
      doctorId: doctor._id.toString(),
      slotStartAt: startAt.toISOString(),
      reason: 'Idempotent checkup',
      idempotencyKey: 'booking-key-12345'
    };

    const responses = await Promise.all(
      Array.from({ length: 2 }, () =>
        request(app).post('/appointments').set('Authorization', `Bearer ${token}`).send(payload)
      )
    );

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(responses[0].body.data.id).toBe(responses[1].body.data.id);
    expect(await AppointmentModel.countDocuments({ idempotencyKey: 'booking-key-12345' })).toBe(1);
    expect(await OutboxMessageModel.countDocuments({ dedupeKey: /^appointment:/ })).toBe(1);
  }, 30_000);

  it('reschedules an appointment and releases the old slot', async () => {
    const { createAccessToken } = await import('../auth/tokens.js');

    const hospital = await HospitalModel.create({ name: 'Move Hospital', slug: 'move-hospital', status: 'active' });
    const patient = await UserModel.create({
      email: 'move@example.com',
      passwordHash: 'hash',
      name: 'Move Patient',
      role: 'patient'
    });
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr Move',
      specialty: 'Cardiology',
      bio: 'Bio',
      consultationFee: 100,
      rating: 4.9,
      active: true
    });
    const firstStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const secondStart = new Date(Date.now() + 48 * 60 * 60 * 1000);
    await AvailabilitySlotModel.create([
      { hospitalId: hospital._id, doctorId: doctor._id, startAt: firstStart, status: 'available', source: 'generated' },
      { hospitalId: hospital._id, doctorId: doctor._id, startAt: secondStart, status: 'available', source: 'generated' }
    ]);

    const token = createAccessToken({ userId: patient._id.toString(), role: 'patient' });
    const booked = await request(app)
      .post('/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({ doctorId: doctor._id.toString(), slotStartAt: firstStart.toISOString(), reason: 'Move me' });

    const moved = await request(app)
      .post(`/appointments/${booked.body.data.id}/reschedule`)
      .set('Authorization', `Bearer ${token}`)
      .send({ slotStartAt: secondStart.toISOString() });

    expect(moved.status).toBe(200);
    expect(moved.body.data.slotStartAt).toBe(secondStart.toISOString());

    const [firstSlot, secondSlot] = await Promise.all([
      AvailabilitySlotModel.findOne({ doctorId: doctor._id, startAt: firstStart }),
      AvailabilitySlotModel.findOne({ doctorId: doctor._id, startAt: secondStart })
    ]);
    expect(firstSlot?.status).toBe('available');
    expect(secondSlot?.status).toBe('booked');
  }, 30_000);

  it('keeps a reschedule atomic when two moves race', async () => {
    const { createAccessToken } = await import('../auth/tokens.js');

    const hospital = await HospitalModel.create({ name: 'Race Hospital', slug: 'race-hospital', status: 'active' });
    const patient = await UserModel.create({
      email: 'race@example.com',
      passwordHash: 'hash',
      name: 'Race Patient',
      role: 'patient'
    });
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr Race',
      specialty: 'Cardiology',
      bio: 'Bio',
      consultationFee: 100,
      rating: 4.9,
      active: true
    });
    const firstStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const leftStart = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const rightStart = new Date(Date.now() + 72 * 60 * 60 * 1000);
    await AvailabilitySlotModel.create([
      { hospitalId: hospital._id, doctorId: doctor._id, startAt: firstStart, status: 'available', source: 'generated' },
      { hospitalId: hospital._id, doctorId: doctor._id, startAt: leftStart, status: 'available', source: 'generated' },
      { hospitalId: hospital._id, doctorId: doctor._id, startAt: rightStart, status: 'available', source: 'generated' }
    ]);

    const token = createAccessToken({ userId: patient._id.toString(), role: 'patient' });
    const booked = await request(app)
      .post('/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({ doctorId: doctor._id.toString(), slotStartAt: firstStart.toISOString(), reason: 'Race' });
    const appointmentId = booked.body.data.id as string;

    const moves = await Promise.all([
      request(app)
        .post(`/appointments/${appointmentId}/reschedule`)
        .set('Authorization', `Bearer ${token}`)
        .send({ slotStartAt: leftStart.toISOString() }),
      request(app)
        .post(`/appointments/${appointmentId}/reschedule`)
        .set('Authorization', `Bearer ${token}`)
        .send({ slotStartAt: rightStart.toISOString() })
    ]);

    expect(moves.every((move) => move.status === 200 || move.status === 409)).toBe(true);
    expect(moves.some((move) => move.status === 200)).toBe(true);

    const appointment = await AppointmentModel.findById(appointmentId);
    const movedTo = appointment?.slotStartAt.toISOString();
    expect([leftStart.toISOString(), rightStart.toISOString()]).toContain(movedTo);

    const slots = await AvailabilitySlotModel.find({
      doctorId: doctor._id,
      startAt: { $in: [firstStart, leftStart, rightStart] }
    });
    const byStart = new Map(slots.map((slot) => [slot.startAt.toISOString(), slot.status]));
    expect(byStart.get(firstStart.toISOString())).toBe('available');
    expect(byStart.get(movedTo!)).toBe('booked');
    const other = movedTo === leftStart.toISOString() ? rightStart : leftStart;
    expect(byStart.get(other.toISOString())).toBe('available');
  }, 40_000);

  it('offers a cancelled slot to the waitlist and converts it on accept', async () => {
    const { createAccessToken } = await import('../auth/tokens.js');

    const hospital = await HospitalModel.create({ name: 'Wait Hospital', slug: 'wait-hospital', status: 'active' });
    const firstPatient = await UserModel.create({
      email: 'first@example.com',
      passwordHash: 'hash',
      name: 'First Patient',
      role: 'patient'
    });
    const secondPatient = await UserModel.create({
      email: 'second@example.com',
      passwordHash: 'hash',
      name: 'Second Patient',
      role: 'patient'
    });
    const doctor = await DoctorModel.create({
      hospitalId: hospital._id,
      name: 'Dr Wait',
      specialty: 'Dermatology',
      bio: 'Bio',
      consultationFee: 100,
      rating: 4.8,
      active: true
    });
    const startAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
    await AvailabilitySlotModel.create({
      hospitalId: hospital._id,
      doctorId: doctor._id,
      startAt,
      status: 'available',
      source: 'generated'
    });

    const firstToken = createAccessToken({ userId: firstPatient._id.toString(), role: 'patient' });
    const secondToken = createAccessToken({ userId: secondPatient._id.toString(), role: 'patient' });
    const booked = await request(app)
      .post('/appointments')
      .set('Authorization', `Bearer ${firstToken}`)
      .send({ doctorId: doctor._id.toString(), slotStartAt: startAt.toISOString(), reason: 'First' });

    const joined = await request(app)
      .post('/appointments/waitlist')
      .set('Authorization', `Bearer ${secondToken}`)
      .send({ doctorId: doctor._id.toString(), reason: 'Need a slot' });
    expect(joined.status).toBe(200);

    const duplicate = await request(app)
      .post('/appointments/waitlist')
      .set('Authorization', `Bearer ${secondToken}`)
      .send({ doctorId: doctor._id.toString(), reason: 'Need a slot' });
    expect(duplicate.status).toBe(409);

    await request(app)
      .post(`/appointments/${booked.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${firstToken}`)
      .send()
      .expect(200);

    const offered = await WaitlistEntryModel.findOne({ patientUserId: secondPatient._id });
    expect(offered?.status).toBe('offered');
    expect(offered?.offeredSlotStartAt?.toISOString()).toBe(startAt.toISOString());

    const accepted = await request(app)
      .post(`/appointments/waitlist/${offered!._id.toString()}/accept`)
      .set('Authorization', `Bearer ${secondToken}`)
      .send();
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.slotStartAt).toBe(startAt.toISOString());

    const converted = await WaitlistEntryModel.findById(offered!._id);
    expect(converted?.status).toBe('converted');
    expect(converted?.appointmentId?.toString()).toBe(accepted.body.data.id);
  }, 30_000);

  it('retries an outbox message before marking it sent', async () => {
    const message = await enqueueOutbox({
      channel: 'email',
      recipient: 'retry@example.com',
      subject: 'Retry check',
      body: 'Body',
      dedupeKey: 'outbox-retry-check'
    });
    expect(message).not.toBeNull();

    const duplicate = await enqueueOutbox({
      channel: 'email',
      recipient: 'retry@example.com',
      subject: 'Retry check',
      body: 'Body',
      dedupeKey: 'outbox-retry-check'
    });
    expect(duplicate).toBeNull();

    let calls = 0;
    const sender = async () => {
      calls += 1;
      if (calls === 1) throw new Error('provider down');
    };

    const first = await processOutboxBatch({ sender });
    expect(first.retried).toBe(1);
    let stored = await OutboxMessageModel.findOne({ dedupeKey: 'outbox-retry-check' });
    expect(stored?.status).toBe('pending');
    expect(stored?.attempts).toBe(1);

    const second = await processOutboxBatch({
      sender,
      now: new Date(Date.now() + 60_000)
    });
    expect(second.sent).toBe(1);
    stored = await OutboxMessageModel.findOne({ dedupeKey: 'outbox-retry-check' });
    expect(stored?.status).toBe('sent');
    expect(stored?.sentAt).toBeTruthy();
  });
