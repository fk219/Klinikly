import { useState, useEffect, type ReactNode } from 'react';
import { Appointment, Doctor, Hospital, DoctorAvailabilityItem, WaitlistEntry } from '../types';
import { isApiError } from '@app/shared';
import {
  apiMyAppointments,
  apiBookAppointment,
  apiCancelAppointment,
  apiRescheduleAppointment,
  apiJoinWaitlist,
  apiMyWaitlist,
  apiAcceptWaitlist,
  apiLeaveWaitlist
} from '../api/appointments';
import { apiGetDoctor, apiGetDoctorAvailability, apiSearchDoctors, apiSearchHospitals } from '../api/search';
import { useAuth } from './authStore';
import { AppointmentContext } from './appointmentStore';

const PAGE_SIZE = 12;

export const AppointmentProvider = ({ children }: { children: ReactNode }) => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorsMeta, setDoctorsMeta] = useState({ page: 1, limit: PAGE_SIZE, total: 0 });
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    const run = async () => {
      const res = await apiSearchHospitals({ page: 1, limit: 50 });
      if (!isApiError(res)) setHospitals(res.data.items);
    };
    void run();
  }, []);

  useEffect(() => {
    if (!userId) {
      setAppointments([]);
      setWaitlist([]);
      return;
    }
    const run = async () => {
      const [appointmentsRes, waitlistRes] = await Promise.all([
        apiMyAppointments(),
        apiMyWaitlist()
      ]);
      if (!isApiError(appointmentsRes)) setAppointments(appointmentsRes.data.items);
      if (!isApiError(waitlistRes)) setWaitlist(waitlistRes.data.items);
    };
    void run();
  }, [userId]);

  const refreshDoctors = async (params?: {
    query?: string; specialty?: string; hospitalId?: string; page?: number; limit?: number;
  }) => {
    setDoctorsLoading(true);
    const res = await apiSearchDoctors({ ...params, page: params?.page ?? 1, limit: params?.limit ?? PAGE_SIZE });
    setDoctorsLoading(false);
    if (isApiError(res)) return;
    setDoctors(res.data.items);
    setDoctorsMeta({ page: res.data.page, limit: res.data.limit, total: res.data.total });
  };

  const refreshHospitals = async (params?: { query?: string }) => {
    const res = await apiSearchHospitals({ ...params, page: 1, limit: 50 });
    if (isApiError(res)) return;
    setHospitals(res.data.items);
  };

  const refreshMyAppointments = async () => {
    if (!user) return;
    const res = await apiMyAppointments();
    if (isApiError(res)) return;
    setAppointments(res.data.items);
  };

  const getDoctorById = async (doctorId: string) => {
    const cached = doctors.find((d) => d.id === doctorId);
    if (cached) return cached;
    const res = await apiGetDoctor(doctorId);
    if (isApiError(res)) return null;
    return res.data;
  };

  const getDoctorAvailability = async (doctorId: string, from: string, to: string): Promise<DoctorAvailabilityItem[]> => {
    const res = await apiGetDoctorAvailability(doctorId, from, to);
    if (isApiError(res)) return [];
    return res.data.items;
  };

  const refreshWaitlist = async () => {
    if (!user) return;
    const res = await apiMyWaitlist();
    if (isApiError(res)) return;
    setWaitlist(res.data.items);
  };

  const bookAppointment = async (params: {
    doctorId: string;
    slotStartAt: string;
    reason: string;
    idempotencyKey?: string;
  }) => {
    const res = await apiBookAppointment({
      ...params,
      idempotencyKey:
        params.idempotencyKey ??
        (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`)
    });
    if (isApiError(res)) return false;
    await refreshMyAppointments();
    await refreshWaitlist();
    return true;
  };

  const rescheduleAppointment = async (appointmentId: string, slotStartAt: string) => {
    const res = await apiRescheduleAppointment(appointmentId, slotStartAt);
    if (isApiError(res)) return false;
    await refreshMyAppointments();
    return true;
  };

  const cancelAppointment = async (appointmentId: string) => {
    const res = await apiCancelAppointment(appointmentId);
    if (isApiError(res)) return false;
    await refreshMyAppointments();
    await refreshWaitlist();
    return true;
  };

  const joinWaitlist = async (params: { doctorId: string; reason: string }) => {
    const res = await apiJoinWaitlist(params);
    if (isApiError(res)) return false;
    await refreshWaitlist();
    return true;
  };

  const acceptWaitlistOffer = async (entryId: string) => {
    const res = await apiAcceptWaitlist(entryId);
    if (isApiError(res)) return false;
    await refreshWaitlist();
    await refreshMyAppointments();
    return true;
  };

  const leaveWaitlist = async (entryId: string) => {
    const res = await apiLeaveWaitlist(entryId);
    if (isApiError(res)) return false;
    await refreshWaitlist();
    return true;
  };

  return (
    <AppointmentContext.Provider value={{
      appointments,
      waitlist,
      doctors,
      doctorsMeta,
      doctorsLoading,
      hospitals,
      refreshDoctors,
      refreshHospitals,
      refreshMyAppointments,
      refreshWaitlist,
      bookAppointment,
      rescheduleAppointment,
      cancelAppointment,
      joinWaitlist,
      acceptWaitlistOffer,
      leaveWaitlist,
      getDoctorById,
      getDoctorAvailability
    }}>
      {children}
    </AppointmentContext.Provider>
  );
};
