import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { recordAppointmentAudit } from '../audit/recordAppointmentAudit.js';
import { env } from '../config.js';
import { AppointmentModel } from '../db/models/Appointment.js';
import { AvailabilityRuleModel } from '../db/models/AvailabilityRule.js';
import { AvailabilitySlotModel } from '../db/models/AvailabilitySlot.js';
import { DoctorModel } from '../db/models/Doctor.js';
import { UserModel } from '../db/models/User.js';
import { WaitlistEntryModel } from '../db/models/WaitlistEntry.js';
import { withTransaction } from '../db/transactions.js';
import { isValidTimeZone } from '../availability/timeZone.js';
import { badRequest, conflict, notFound } from '../http/errors.js';
import { requireAuth, requireRole } from '../http/middleware/auth.js';
import {
  queueAppointmentMessage,
  queueWaitlistOffer
} from '../outbox/appointmentMessages.js';

export const appointmentsRouter = Router();

appointmentsRouter.use(requireAuth(), requireRole('patient'));

const bookSchema = z.object({
  doctorId: z.string(),
  slotStartAt: z.string().datetime(),
  reason: z.string().min(1).max(500),
  idempotencyKey: z.string().min(8).max(128).optional()
});

const rescheduleSchema = z.object({
  slotStartAt: z.string().datetime()
});

const waitlistSchema = z.object({
  doctorId: z.string(),
  reason: z.string().min(1).max(500),
  preferredFrom: z.string().datetime().optional(),
  preferredTo: z.string().datetime().optional()
});

const isDuplicateKey = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const safeTimezone = (value?: string | null, fallback = 'UTC') =>
  value && isValidTimeZone(value) ? value : fallback;

const findIdempotentAppointment = async (
  patientUserId: mongoose.Types.ObjectId,
  idempotencyKey: string
) => {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const appointment = await AppointmentModel.findOne({
      patientUserId,
      idempotencyKey
    });
    if (appointment) return appointment;
    await sleep(20 * (attempt + 1));
  }
  return null;
};

const serializeAppointment = (appointment: {
  _id: mongoose.Types.ObjectId;
  hospitalId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  patientUserId: mongoose.Types.ObjectId;
  slotStartAt: Date;
  timezone?: string;
  reason: string;
  status: string;
  createdAt: Date;
}) => ({
  id: appointment._id.toString(),
  hospitalId: appointment.hospitalId.toString(),
  doctorId: appointment.doctorId.toString(),
  patientUserId: appointment.patientUserId.toString(),
  slotStartAt: appointment.slotStartAt.toISOString(),
  timezone: appointment.timezone ?? 'UTC',
  reason: appointment.reason,
  status: appointment.status,
  createdAt: appointment.createdAt.toISOString()
});

const serializeWaitlist = (entry: {
  _id: mongoose.Types.ObjectId;
  hospitalId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  patientUserId: mongoose.Types.ObjectId;
  reason: string;
  timezone?: string;
  preferredFrom?: Date | null;
  preferredTo?: Date | null;
  status: string;
  offeredSlotStartAt?: Date | null;
  offerExpiresAt?: Date | null;
  appointmentId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
}) => ({
  id: entry._id.toString(),
  hospitalId: entry.hospitalId.toString(),
  doctorId: entry.doctorId.toString(),
  patientUserId: entry.patientUserId.toString(),
  reason: entry.reason,
  timezone: entry.timezone ?? 'UTC',
  preferredFrom: entry.preferredFrom ? entry.preferredFrom.toISOString() : null,
  preferredTo: entry.preferredTo ? entry.preferredTo.toISOString() : null,
  status: entry.status,
  offeredSlotStartAt: entry.offeredSlotStartAt ? entry.offeredSlotStartAt.toISOString() : null,
  offerExpiresAt: entry.offerExpiresAt ? entry.offerExpiresAt.toISOString() : null,
  appointmentId: entry.appointmentId ? entry.appointmentId.toString() : null,
  createdAt: entry.createdAt.toISOString()
});

const loadPatient = async (userId: string) => {
  const patient = await UserModel.findById(userId).select('email phone name').lean<{
    email: string;
    phone?: string;
    name: string;
  }>();
  return patient;
};

const offerWaitlistSlot = async ({
  hospitalId,
  doctorId,
  slotStartAt
}: {
  hospitalId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  slotStartAt: Date;
}) => {
  if (slotStartAt.getTime() <= Date.now()) return null;

  const candidates = await WaitlistEntryModel.find({
    doctorId,
    status: 'waiting'
  })
    .sort({ createdAt: 1 })
    .limit(25);

  const match = candidates.find((entry) => {
    if (entry.preferredFrom && slotStartAt < entry.preferredFrom) return false;
    if (entry.preferredTo && slotStartAt > entry.preferredTo) return false;
    return true;
  });

  if (!match) return null;

  const offerExpiresAt = new Date(
    Date.now() + env.WAITLIST_OFFER_TTL_MINUTES * 60 * 1000
  );
  const updated = await WaitlistEntryModel.findOneAndUpdate(
    { _id: match._id, status: 'waiting' },
    {
      $set: {
        status: 'offered',
        offeredSlotStartAt: slotStartAt,
        offerExpiresAt
      }
    },
    { new: true }
  );

  if (!updated) return null;

  const [doctor, patient] = await Promise.all([
    DoctorModel.findById(doctorId).select('name').lean<{ name: string }>(),
    loadPatient(updated.patientUserId.toString())
  ]);

  if (patient) {
    await queueWaitlistOffer({
      entryId: updated._id.toString(),
      patient,
      doctorName: doctor?.name ?? 'your doctor',
      slotStartAt,
      expiresAt: offerExpiresAt
    }).catch((error) => {
      process.stderr.write(`Waitlist offer message failed: ${String(error)}\n`);
    });
  }

  await recordAppointmentAudit({
    hospitalId,
    actorUserId: updated.patientUserId.toString(),
    actorRole: 'patient',
    action: 'waitlist.offered',
    entityId: updated._id,
    metadata: {
      doctorId: doctorId.toString(),
      slotStartAt: slotStartAt.toISOString(),
      offerExpiresAt: offerExpiresAt.toISOString()
    }
  }).catch(() => undefined);

  return updated;
};

appointmentsRouter.post('/', async (req, res, next) => {
  try {
    const input = bookSchema.parse(req.body);
    const patientId = new mongoose.Types.ObjectId(req.auth!.userId);

    if (input.idempotencyKey) {
      const existing = await findIdempotentAppointment(patientId, input.idempotencyKey);
      if (existing) {
        return res.json({
          data: serializeAppointment(existing),
          idempotentReplay: true
        });
      }
    }

    if (!mongoose.isValidObjectId(input.doctorId)) return next(notFound());

    const doctor = await DoctorModel.findOne({ _id: input.doctorId, active: true });
    if (!doctor) return next(notFound());

    const rule = await AvailabilityRuleModel.findOne({ doctorId: doctor._id })
      .select('timezone')
      .lean<{ timezone?: string }>();
    const timezone = safeTimezone(rule?.timezone);

    const startAt = new Date(input.slotStartAt);
    if (startAt.getTime() <= Date.now()) {
      return next(badRequest('Slot time has already passed'));
    }

    const slot = await AvailabilitySlotModel.findOneAndUpdate(
      { doctorId: doctor._id, startAt, status: 'available' },
      { $set: { status: 'booked', source: 'override' } },
      { new: true }
    );

    if (!slot) {
      if (input.idempotencyKey) {
        const existing = await findIdempotentAppointment(
          patientId,
          input.idempotencyKey
        );
        if (existing) {
          return res.json({
            data: serializeAppointment(existing),
            idempotentReplay: true
          });
        }
      }
      return next(conflict('Slot not available'));
    }

    let appointment;
    try {
      appointment = await AppointmentModel.create({
        hospitalId: doctor.hospitalId,
        patientUserId: patientId,
        doctorId: doctor._id,
        slotStartAt: startAt,
        timezone,
        reason: input.reason,
        status: 'scheduled',
        idempotencyKey: input.idempotencyKey ?? null
      });
    } catch (error) {
      await AvailabilitySlotModel.updateOne(
        { _id: slot._id },
        { $set: { status: 'available', source: 'override' } }
      );

      if (input.idempotencyKey && isDuplicateKey(error)) {
        const existing = await findIdempotentAppointment(
          patientId,
          input.idempotencyKey
        );
        if (existing) {
          return res.json({
            data: serializeAppointment(existing),
            idempotentReplay: true
          });
        }
      }

      throw error;
    }

    await recordAppointmentAudit({
      hospitalId: appointment.hospitalId,
      actorUserId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'appointment.booked',
      entityId: appointment._id,
      metadata: {
        doctorId: appointment.doctorId.toString(),
        slotStartAt: appointment.slotStartAt.toISOString(),
        idempotencyKey: input.idempotencyKey ?? null
      }
    });

    const patient = await loadPatient(req.auth!.userId);
    if (patient) {
      await queueAppointmentMessage({
        appointment,
        patient,
        kind: 'booked'
      }).catch((error) => {
        process.stderr.write(`Booking message failed: ${String(error)}\n`);
      });
    }

    return res.json({
      data: serializeAppointment(appointment),
      idempotentReplay: false
    });
  } catch (err) {
    return next(err);
  }
});

const cancelSchema = z.object({ appointmentId: z.string() });

appointmentsRouter.post('/:appointmentId/cancel', async (req, res, next) => {
  try {
    const { appointmentId } = cancelSchema.parse(req.params);
    if (!mongoose.isValidObjectId(appointmentId)) return next(notFound());

    const appointment = await AppointmentModel.findOne({
      _id: appointmentId,
      patientUserId: new mongoose.Types.ObjectId(req.auth!.userId)
    });
    if (!appointment) return next(notFound());
    if (appointment.status !== 'scheduled') return next(conflict('Appointment not cancellable'));

    appointment.status = 'cancelled';
    await appointment.save();

    await AvailabilitySlotModel.updateOne(
      { doctorId: appointment.doctorId, startAt: appointment.slotStartAt, status: 'booked' },
      { $set: { status: 'available', source: 'override' } }
    );

    await recordAppointmentAudit({
      hospitalId: appointment.hospitalId,
      actorUserId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'appointment.cancelled',
      entityId: appointment._id,
      metadata: {
        doctorId: appointment.doctorId.toString(),
        slotStartAt: appointment.slotStartAt.toISOString()
      }
    });

    const patient = await loadPatient(req.auth!.userId);
    if (patient) {
      await queueAppointmentMessage({
        appointment,
        patient,
        kind: 'cancelled'
      }).catch((error) => {
        process.stderr.write(`Cancellation message failed: ${String(error)}\n`);
      });
    }

    await offerWaitlistSlot({
      hospitalId: appointment.hospitalId,
      doctorId: appointment.doctorId,
      slotStartAt: appointment.slotStartAt
    }).catch((error) => {
      process.stderr.write(`Waitlist offer failed: ${String(error)}\n`);
    });

    return res.json({ data: { ok: true } });
  } catch (err) {
    return next(err);
  }
});

appointmentsRouter.post('/:appointmentId/reschedule', async (req, res, next) => {
  try {
    const { appointmentId } = cancelSchema.parse(req.params);
    const input = rescheduleSchema.parse(req.body);

    if (!mongoose.isValidObjectId(appointmentId)) return next(notFound());

    const nextStartAt = new Date(input.slotStartAt);
    if (nextStartAt.getTime() <= Date.now()) {
      return next(badRequest('New slot time has already passed'));
    }

    const { updated, previousStartAt } = await withTransaction(async (session) => {
      const appointmentQuery = AppointmentModel.findOne({
        _id: appointmentId,
        patientUserId: new mongoose.Types.ObjectId(req.auth!.userId)
      });
      if (session) appointmentQuery.session(session);
      const appointment = await appointmentQuery;

      if (!appointment) throw notFound();
      if (appointment.status !== 'scheduled') {
        throw conflict('Only a scheduled appointment can be rescheduled');
      }
      if (nextStartAt.getTime() === appointment.slotStartAt.getTime()) {
        throw badRequest('Choose a different slot');
      }

      const doctorQuery = DoctorModel.findOne({
        _id: appointment.doctorId,
        active: true
      });
      if (session) doctorQuery.session(session);
      const doctor = await doctorQuery;
      if (!doctor) throw conflict('Doctor is no longer available');

      const ruleQuery = AvailabilityRuleModel.findOne({ doctorId: appointment.doctorId })
        .select('timezone');
      if (session) ruleQuery.session(session);
      const rule = await ruleQuery.lean<{ timezone?: string }>();
      const timezone = safeTimezone(rule?.timezone, safeTimezone(appointment.timezone));

      const nextSlotQuery = AvailabilitySlotModel.findOneAndUpdate(
        { doctorId: appointment.doctorId, startAt: nextStartAt, status: 'available' },
        { $set: { status: 'booked', source: 'override' } },
        { new: true }
      );
      if (session) nextSlotQuery.session(session);
      const nextSlot = await nextSlotQuery;
      if (!nextSlot) throw conflict('New slot is not available');

      const oldStartAt = appointment.slotStartAt;
      const updateQuery = AppointmentModel.findOneAndUpdate(
        {
          _id: appointment._id,
          status: 'scheduled',
          slotStartAt: oldStartAt
        },
        { $set: { slotStartAt: nextStartAt, timezone } },
        { new: true }
      );
      if (session) updateQuery.session(session);
      const moved = await updateQuery;

      if (!moved) {
        // Standalone test databases have no transaction to roll back, so undo
        // the claim explicitly. A replica set aborts the whole session.
        if (!session) {
          await AvailabilitySlotModel.updateOne(
            { _id: nextSlot._id },
            { $set: { status: 'available', source: 'override' } }
          );
        }
        throw conflict('Appointment changed; refresh and try again');
      }

      const releaseQuery = AvailabilitySlotModel.updateOne(
        {
          doctorId: appointment.doctorId,
          startAt: oldStartAt,
          status: 'booked'
        },
        { $set: { status: 'available', source: 'override' } }
      );
      if (session) releaseQuery.session(session);
      await releaseQuery;

      return { updated: moved, previousStartAt: oldStartAt };
    });

    await recordAppointmentAudit({
      hospitalId: updated.hospitalId,
      actorUserId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'appointment.rescheduled',
      entityId: updated._id,
      metadata: {
        doctorId: updated.doctorId.toString(),
        previousSlotStartAt: previousStartAt.toISOString(),
        slotStartAt: updated.slotStartAt.toISOString()
      }
    });

    const patient = await loadPatient(req.auth!.userId);
    if (patient) {
      await queueAppointmentMessage({
        appointment: updated,
        patient,
        kind: 'rescheduled',
        extra: `Previous time: ${previousStartAt.toISOString()}`
      }).catch((error) => {
        process.stderr.write(`Reschedule message failed: ${String(error)}\n`);
      });
    }

    return res.json({ data: serializeAppointment(updated) });
  } catch (err) {
    return next(err);
  }
});

appointmentsRouter.post('/waitlist', async (req, res, next) => {
  try {
    const input = waitlistSchema.parse(req.body);
    if (!mongoose.isValidObjectId(input.doctorId)) return next(notFound());

    const doctor = await DoctorModel.findOne({ _id: input.doctorId, active: true });
    if (!doctor) return next(notFound());

    const rule = await AvailabilityRuleModel.findOne({ doctorId: doctor._id })
      .select('timezone')
      .lean<{ timezone?: string }>();
    const timezone = safeTimezone(rule?.timezone);

    const preferredFrom = input.preferredFrom ? new Date(input.preferredFrom) : null;
    const preferredTo = input.preferredTo ? new Date(input.preferredTo) : null;
    if (preferredFrom && preferredTo && preferredFrom > preferredTo) {
      return next(badRequest('Preferred window is invalid'));
    }

    const entry = await WaitlistEntryModel.create({
      hospitalId: doctor.hospitalId,
      doctorId: doctor._id,
      patientUserId: new mongoose.Types.ObjectId(req.auth!.userId),
      reason: input.reason,
      timezone,
      preferredFrom,
      preferredTo,
      status: 'waiting'
    }).catch((error) => {
      if (isDuplicateKey(error)) return null;
      throw error;
    });

    if (!entry) {
      return next(conflict('You are already on this doctor’s waitlist'));
    }

    await recordAppointmentAudit({
      hospitalId: doctor.hospitalId,
      actorUserId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'waitlist.joined',
      entityId: entry._id,
      metadata: { doctorId: doctor._id.toString() }
    });

    return res.json({ data: serializeWaitlist(entry) });
  } catch (err) {
    return next(err);
  }
});

appointmentsRouter.post('/waitlist/:entryId/accept', async (req, res, next) => {
  try {
    const { entryId } = z.object({ entryId: z.string() }).parse(req.params);
    if (!mongoose.isValidObjectId(entryId)) return next(notFound());

    const entry = await WaitlistEntryModel.findOne({
      _id: entryId,
      patientUserId: new mongoose.Types.ObjectId(req.auth!.userId)
    });
    if (!entry) return next(notFound());

    if (entry.status !== 'offered' || !entry.offeredSlotStartAt || !entry.offerExpiresAt) {
      return next(conflict('No active offer for this waitlist entry'));
    }
    if (entry.offerExpiresAt.getTime() <= Date.now()) {
      entry.status = 'expired';
      await entry.save();
      return next(conflict('The waitlist offer has expired'));
    }

    const doctor = await DoctorModel.findOne({ _id: entry.doctorId, active: true });
    if (!doctor) return next(conflict('Doctor is no longer available'));

    const rule = await AvailabilityRuleModel.findOne({ doctorId: doctor._id })
      .select('timezone')
      .lean<{ timezone?: string }>();
    const timezone = safeTimezone(rule?.timezone);

    const slot = await AvailabilitySlotModel.findOneAndUpdate(
      {
        doctorId: entry.doctorId,
        startAt: entry.offeredSlotStartAt,
        status: 'available'
      },
      { $set: { status: 'booked', source: 'override' } },
      { new: true }
    );
    if (!slot) return next(conflict('Offered slot is no longer available'));

    const appointment = await AppointmentModel.create({
      hospitalId: entry.hospitalId,
      patientUserId: entry.patientUserId,
      doctorId: entry.doctorId,
      slotStartAt: entry.offeredSlotStartAt,
      timezone,
      reason: entry.reason,
      status: 'scheduled',
      idempotencyKey: `waitlist:${entry._id.toString()}`
    }).catch(async (error) => {
      await AvailabilitySlotModel.updateOne(
        { _id: slot._id },
        { $set: { status: 'available', source: 'override' } }
      );
      throw error;
    });

    entry.status = 'converted';
    entry.appointmentId = appointment._id;
    await entry.save();

    await recordAppointmentAudit({
      hospitalId: appointment.hospitalId,
      actorUserId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'waitlist.accepted',
      entityId: entry._id,
      metadata: {
        appointmentId: appointment._id.toString(),
        slotStartAt: appointment.slotStartAt.toISOString()
      }
    });

    const patient = await loadPatient(req.auth!.userId);
    if (patient) {
      await queueAppointmentMessage({
        appointment,
        patient,
        kind: 'booked'
      }).catch((error) => {
        process.stderr.write(`Waitlist booking message failed: ${String(error)}\n`);
      });
    }

    return res.json({ data: serializeAppointment(appointment) });
  } catch (err) {
    return next(err);
  }
});

appointmentsRouter.post('/waitlist/:entryId/leave', async (req, res, next) => {
  try {
    const { entryId } = z.object({ entryId: z.string() }).parse(req.params);
    if (!mongoose.isValidObjectId(entryId)) return next(notFound());

    const entry = await WaitlistEntryModel.findOneAndUpdate(
      {
        _id: entryId,
        patientUserId: new mongoose.Types.ObjectId(req.auth!.userId),
        status: { $in: ['waiting', 'offered'] }
      },
      { $set: { status: 'cancelled' } },
      { new: true }
    );
    if (!entry) return next(notFound());

    return res.json({ data: { ok: true } });
  } catch (err) {
    return next(err);
  }
});

export const meRouter = Router();

meRouter.use(requireAuth());

meRouter.get('/', async (req, res, next) => {
  try {
    const user = await UserModel.findById(req.auth!.userId).lean<{
      _id: mongoose.Types.ObjectId;
      email: string;
      name: string;
      role: string;
      phone?: string;
    }>();
    if (!user) return next(notFound());
    return res.json({
      data: {
        user: {
          id: user._id.toString(),
          email: user.email,
          name: user.name,
          role: user.role,
          phone: user.phone ?? null
        }
      }
    });
  } catch (err) {
    return next(err);
  }
});

meRouter.get('/appointments', async (req, res, next) => {
  try {
    const items = await AppointmentModel.find({
      patientUserId: new mongoose.Types.ObjectId(req.auth!.userId)
    })
      .sort({ slotStartAt: -1 })
      .limit(200);

    return res.json({
      data: {
        items: items.map((appointment) => serializeAppointment(appointment))
      }
    });
  } catch (err) {
    return next(err);
  }
});

meRouter.get('/waitlist', async (req, res, next) => {
  try {
    const items = await WaitlistEntryModel.find({
      patientUserId: new mongoose.Types.ObjectId(req.auth!.userId)
    })
      .sort({ createdAt: -1 })
      .limit(50);

    return res.json({ data: { items: items.map((entry) => serializeWaitlist(entry)) } });
  } catch (err) {
    return next(err);
  }
});
