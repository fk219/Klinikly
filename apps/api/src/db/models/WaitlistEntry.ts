import mongoose, { Schema } from 'mongoose';

export type WaitlistStatus = 'waiting' | 'offered' | 'converted' | 'expired' | 'cancelled';

export type WaitlistEntryDoc = {
  _id: mongoose.Types.ObjectId;
  hospitalId: mongoose.Types.ObjectId;
  doctorId: mongoose.Types.ObjectId;
  patientUserId: mongoose.Types.ObjectId;
  reason: string;
  timezone: string;
  preferredFrom?: Date | null;
  preferredTo?: Date | null;
  status: WaitlistStatus;
  offeredSlotStartAt?: Date | null;
  offerExpiresAt?: Date | null;
  appointmentId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
};

const waitlistSchema = new Schema<WaitlistEntryDoc>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
    patientUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    timezone: { type: String, required: true, default: 'UTC' },
    preferredFrom: { type: Date, default: null },
    preferredTo: { type: Date, default: null },
    status: {
      type: String,
      required: true,
      enum: ['waiting', 'offered', 'converted', 'expired', 'cancelled'],
      default: 'waiting',
      index: true
    },
    offeredSlotStartAt: { type: Date, default: null },
    offerExpiresAt: { type: Date, default: null },
    appointmentId: { type: Schema.Types.ObjectId, ref: 'Appointment', default: null }
  },
  { timestamps: true }
);

waitlistSchema.index({ doctorId: 1, status: 1, createdAt: 1 });
waitlistSchema.index({ patientUserId: 1, status: 1, createdAt: -1 });
waitlistSchema.index(
  { doctorId: 1, patientUserId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['waiting', 'offered'] } },
    name: 'active_waitlist_entry'
  }
);

export const WaitlistEntryModel =
  mongoose.models.WaitlistEntry ??
  mongoose.model<WaitlistEntryDoc>('WaitlistEntry', waitlistSchema);
