import mongoose, { Schema } from 'mongoose';

export type OutboxStatus = 'pending' | 'sent' | 'failed';
export type OutboxChannel = 'email' | 'sms' | 'log';

export type OutboxMessageDoc = {
  _id: mongoose.Types.ObjectId;
  channel: OutboxChannel;
  recipient: string;
  subject: string;
  body: string;
  dedupeKey: string;
  status: OutboxStatus;
  attempts: number;
  availableAt: Date;
  sentAt?: Date | null;
  lastError?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const outboxSchema = new Schema<OutboxMessageDoc>(
  {
    channel: { type: String, required: true, enum: ['email', 'sms', 'log'], index: true },
    recipient: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, required: true, maxlength: 5000 },
    dedupeKey: { type: String, required: true, unique: true, index: true },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'sent', 'failed'],
      default: 'pending',
      index: true
    },
    attempts: { type: Number, default: 0, min: 0 },
    availableAt: { type: Date, required: true, index: true },
    sentAt: { type: Date, default: null },
    lastError: { type: String, default: null }
  },
  { timestamps: true }
);

outboxSchema.index({ status: 1, availableAt: 1, createdAt: 1 });

export const OutboxMessageModel =
  mongoose.models.OutboxMessage ??
  mongoose.model<OutboxMessageDoc>('OutboxMessage', outboxSchema);
