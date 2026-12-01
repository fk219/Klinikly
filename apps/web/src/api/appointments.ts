import type { ApiResponse, Appointment, WaitlistEntry } from '@app/shared';
import { apiClient } from './client';

export const apiBookAppointment = async (params: {
  doctorId: string;
  slotStartAt: string;
  reason: string;
  idempotencyKey?: string;
}): Promise<ApiResponse<Appointment>> => apiClient.post('/appointments', params);

export const apiCancelAppointment = async (appointmentId: string): Promise<ApiResponse<{ ok: boolean }>> =>
  apiClient.post(`/appointments/${appointmentId}/cancel`);

export const apiRescheduleAppointment = async (
  appointmentId: string,
  slotStartAt: string
): Promise<ApiResponse<Appointment>> =>
  apiClient.post(`/appointments/${appointmentId}/reschedule`, { slotStartAt });

export const apiMyAppointments = async (): Promise<ApiResponse<{ items: Appointment[] }>> =>
  apiClient.get('/me/appointments');

export const apiJoinWaitlist = async (params: {
  doctorId: string;
  reason: string;
  preferredFrom?: string;
  preferredTo?: string;
}): Promise<ApiResponse<WaitlistEntry>> => apiClient.post('/appointments/waitlist', params);

export const apiMyWaitlist = async (): Promise<ApiResponse<{ items: WaitlistEntry[] }>> =>
  apiClient.get('/me/waitlist');

export const apiAcceptWaitlist = async (entryId: string): Promise<ApiResponse<Appointment>> =>
  apiClient.post(`/appointments/waitlist/${entryId}/accept`);

export const apiLeaveWaitlist = async (entryId: string): Promise<ApiResponse<{ ok: boolean }>> =>
  apiClient.post(`/appointments/waitlist/${entryId}/leave`);
