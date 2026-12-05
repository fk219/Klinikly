import type { Appointment, Doctor, Hospital, UserRole, WaitlistEntry } from '@app/shared';

export type { Appointment, Doctor, Hospital, UserRole, WaitlistEntry } from '@app/shared';

export type User = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string;
};

export type DoctorAvailabilityItem = {
  id: string;
  startAt: string;
  localDate?: string;
  timezone?: string;
};

export interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<boolean>;
  register: (userData: { name: string; email: string; phone?: string; password: string }) => Promise<boolean>;
  logout: () => Promise<void>;
  loading: boolean;
}

export interface AppointmentContextType {
  appointments: Appointment[];
  waitlist: WaitlistEntry[];
  doctors: Doctor[];
  doctorsMeta: { page: number; limit: number; total: number };
  hospitals: Hospital[];
  doctorsLoading: boolean;
  refreshDoctors: (params?: { query?: string; specialty?: string; hospitalId?: string; page?: number; limit?: number }) => Promise<void>;
  refreshHospitals: (params?: { query?: string }) => Promise<void>;
  refreshMyAppointments: () => Promise<void>;
  refreshWaitlist: () => Promise<void>;
  bookAppointment: (params: { doctorId: string; slotStartAt: string; reason: string; idempotencyKey?: string }) => Promise<boolean>;
  rescheduleAppointment: (appointmentId: string, slotStartAt: string) => Promise<boolean>;
  cancelAppointment: (appointmentId: string) => Promise<boolean>;
  joinWaitlist: (params: { doctorId: string; reason: string }) => Promise<boolean>;
  acceptWaitlistOffer: (entryId: string) => Promise<boolean>;
  leaveWaitlist: (entryId: string) => Promise<boolean>;
  getDoctorById: (doctorId: string) => Promise<Doctor | null>;
  getDoctorAvailability: (doctorId: string, from: string, to: string) => Promise<DoctorAvailabilityItem[]>;
}
