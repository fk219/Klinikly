import type { AppointmentDoc } from '../db/models/Appointment.js';
import type { UserDoc } from '../db/models/User.js';
import { enqueueOutbox } from './outbox.service.js';

type AppointmentMessageKind = 'booked' | 'cancelled' | 'rescheduled';

const channelFor = (user: Pick<UserDoc, 'email' | 'phone'>) => {
  const channels: Array<{ channel: 'email' | 'sms'; recipient: string }> = [];
  if (user.email) channels.push({ channel: 'email', recipient: user.email });
  if (user.phone) channels.push({ channel: 'sms', recipient: user.phone });
  return channels;
};

export const queueAppointmentMessage = async ({
  appointment,
  patient,
  kind,
  extra
}: {
  appointment: AppointmentDoc;
  patient: Pick<UserDoc, 'email' | 'phone' | 'name'>;
  kind: AppointmentMessageKind;
  extra?: string;
}) => {
  const subject =
    kind === 'booked'
      ? 'Your Klinikly appointment is confirmed'
      : kind === 'cancelled'
        ? 'Your Klinikly appointment was cancelled'
        : 'Your Klinikly appointment moved';

  const body = [
    `Hi ${patient.name || 'there'},`,
    '',
    kind === 'booked'
      ? 'Your appointment is confirmed.'
      : kind === 'cancelled'
        ? 'Your appointment has been cancelled and the slot was released.'
        : 'Your appointment has been rescheduled.',
    `Time: ${appointment.slotStartAt.toISOString()}`,
    `Reason: ${appointment.reason}`,
    extra ?? '',
    '',
    'This is a demo notification from Klinikly.'
  ]
    .filter(Boolean)
    .join('\n');

  const messages = [];
  for (const target of channelFor(patient)) {
    messages.push(
      await enqueueOutbox({
        channel: target.channel,
        recipient: target.recipient,
        subject,
        body,
        dedupeKey: `appointment:${appointment._id.toString()}:${kind}:${appointment.slotStartAt.toISOString()}:${target.channel}`
      })
    );
  }

  return messages.filter(Boolean);
};

export const queueWaitlistOffer = async ({
  entryId,
  patient,
  doctorName,
  slotStartAt,
  expiresAt
}: {
  entryId: string;
  patient: Pick<UserDoc, 'email' | 'phone' | 'name'>;
  doctorName: string;
  slotStartAt: Date;
  expiresAt: Date;
}) => {
  const subject = 'A Klinikly slot opened up';
  const body = [
    `Hi ${patient.name || 'there'},`,
    '',
    `A slot with ${doctorName} opened at ${slotStartAt.toISOString()}.`,
    `It is held for you until ${expiresAt.toISOString()}.`,
    'Accept it from your Klinikly waitlist to confirm the appointment.',
    '',
    'This is a demo notification from Klinikly.'
  ].join('\n');

  const messages = [];
  for (const target of channelFor(patient)) {
    messages.push(
      await enqueueOutbox({
        channel: target.channel,
        recipient: target.recipient,
        subject,
        body,
        dedupeKey: `waitlist:${entryId}:offer:${slotStartAt.toISOString()}:${target.channel}`
      })
    );
  }

  return messages.filter(Boolean);
};
