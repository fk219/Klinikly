import { useEffect, useState, type FC } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarCheck,
  CalendarPlus,
  CalendarX,
  Clock3,
  Users,
  UserX,
} from 'lucide-react';
import { isApiError } from '@app/shared';
import { apiListDoctors, apiGetHospital, type AdminDoctor } from '../api/doctors';
import { apiListAppointments, type AdminAppointment } from '../api/appointments';

const statusTone = (status: string) =>
  status === 'scheduled'
    ? 'text-[var(--pine)]'
    : status === 'cancelled'
      ? 'text-[var(--coral)]'
      : 'text-[var(--muted)]';

const partOfDay = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
};

const dateKey = (value: string, timezone = 'UTC') =>
  new Date(value).toLocaleDateString('en-CA', { timeZone: timezone });

export const DashboardPage: FC = () => {
  const [hospitalName, setHospitalName] = useState('');
  const [doctors, setDoctors] = useState<AdminDoctor[]>([]);
  const [appointments, setAppointments] = useState<AdminAppointment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const run = async () => {
      const [hospitalRes, doctorsRes, appointmentsRes] = await Promise.all([
        apiGetHospital(),
        apiListDoctors(),
        apiListAppointments(),
      ]);
      if (!isApiError(hospitalRes)) setHospitalName(hospitalRes.data.name);
      if (!isApiError(doctorsRes)) setDoctors(doctorsRes.data.items);
      if (!isApiError(appointmentsRes)) setAppointments(appointmentsRes.data.items);
      setLoading(false);
    };
    void run();
  }, []);

  const now = new Date();
  const upcoming = appointments
    .filter(
      (appointment) => new Date(appointment.slotStartAt) > now && appointment.status === 'scheduled'
    )
    .sort((a, b) => new Date(a.slotStartAt).getTime() - new Date(b.slotStartAt).getTime());
  const completed = appointments.filter((appointment) => appointment.status === 'completed');
  const cancelled = appointments.filter((appointment) => appointment.status === 'cancelled');

  const todayAppointments = appointments.filter(
    (appointment) =>
      appointment.status === 'scheduled' &&
      dateKey(appointment.slotStartAt, appointment.timezone) ===
        new Date().toLocaleDateString('en-CA', { timeZone: appointment.timezone || 'UTC' })
  );

  const doctorsWithoutBookings = doctors.filter(
    (doctor) => !upcoming.some((appointment) => appointment.doctorId === doctor.id)
  );

  const nextAppointment = upcoming[0];

  const recentAppointments = [...appointments]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6);

  const doctorName = (id: string) => doctors.find((doctor) => doctor.id === id)?.name ?? 'Doctor unavailable';
  const doctorSpecialty = (id: string) => doctors.find((doctor) => doctor.id === id)?.specialty ?? '';

  const formatDate = (value: string, timezone = 'UTC') =>
    new Date(value).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: timezone
    });
  const formatTime = (value: string, timezone = 'UTC') =>
    new Date(value).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone
    });

  const todayLabel = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  if (loading) {
    return (
      <div className="admin-page">
        <div className="h-9 w-64 animate-pulse rounded-xl bg-[var(--stone)] motion-reduce:animate-none" />
        <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded-md bg-[var(--stone)] motion-reduce:animate-none" />
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-[68px] animate-pulse rounded-2xl border border-[var(--line)] bg-[var(--stone)] motion-reduce:animate-none"
            />
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-[92px] animate-pulse rounded-2xl border border-[var(--line)] bg-[var(--stone)] motion-reduce:animate-none"
            />
          ))}
        </div>
        <div className="mt-6 h-72 animate-pulse rounded-2xl border border-[var(--line)] bg-[var(--stone)] motion-reduce:animate-none" />
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--muted)]">
          Opening the hospital ledger…
        </p>
      </div>
    );
  }

  const context = upcoming.length
    ? `${upcoming.length} ${upcoming.length === 1 ? 'appointment is' : 'appointments are'} scheduled ahead across ${doctors.length} ${doctors.length === 1 ? 'doctor' : 'doctors'}. Today is ${todayLabel}.`
    : `No appointments are booked ahead. ${doctors.length} ${doctors.length === 1 ? 'doctor is' : 'doctors are'} on the roster. Today is ${todayLabel}.`;

  const kpis = [
    { label: 'Doctors', value: doctors.length, note: 'on the hospital roster' },
    { label: 'Appointments', value: appointments.length, note: 'booked all time' },
    { label: 'Completed', value: completed.length, note: 'consultations closed' },
    { label: 'Upcoming', value: upcoming.length, note: 'scheduled ahead' },
  ];

  return (
    <div className="admin-page">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="admin-title text-balance">Good {partOfDay()}.</h1>
          <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-[var(--muted)]">
            {context}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/availability" className="portal-button">
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            Manage availability
          </Link>
          <Link to="/doctors" className="portal-button portal-button--solid">
            <Users className="h-4 w-4" aria-hidden="true" />
            Doctors
          </Link>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        <Link to="/appointments" className="attention-tile">
          <span className="attention-tile__icon tone-pine">
            <CalendarCheck className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ink)]">
                {todayAppointments.length}
              </span>
              <span className="truncate text-[13px] text-[var(--ink)]/90">today</span>
            </span>
            <span className="mt-1.5 block truncate text-[11.5px] text-[var(--muted)]">
              on today&apos;s list
            </span>
          </span>
          <ArrowUpRight className="attention-tile__chevron h-4 w-4" aria-hidden="true" />
        </Link>

        <Link to="/doctors" className="attention-tile">
          <span className="attention-tile__icon tone-neutral">
            <UserX className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ink)]">
                {doctorsWithoutBookings.length}
              </span>
              <span className="truncate text-[13px] text-[var(--ink)]/90">without bookings</span>
            </span>
            <span className="mt-1.5 block truncate text-[11.5px] text-[var(--muted)]">
              doctors with no slot ahead
            </span>
          </span>
          <ArrowUpRight className="attention-tile__chevron h-4 w-4" aria-hidden="true" />
        </Link>

        <Link to="/appointments" className="attention-tile">
          <span className="attention-tile__icon tone-coral">
            <CalendarX className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ink)]">
                {cancelled.length}
              </span>
              <span className="truncate text-[13px] text-[var(--ink)]/90">cancelled</span>
            </span>
            <span className="mt-1.5 block truncate text-[11.5px] text-[var(--muted)]">
              slots released
            </span>
          </span>
          <ArrowUpRight className="attention-tile__chevron h-4 w-4" aria-hidden="true" />
        </Link>

        <Link to="/appointments" className="attention-tile">
          <span className="attention-tile__icon tone-sage">
            <Clock3 className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ink)]">
                {nextAppointment ? formatTime(nextAppointment.slotStartAt, nextAppointment.timezone) : '—'}
              </span>
              <span className="truncate text-[13px] text-[var(--ink)]/90">
                {nextAppointment ? doctorName(nextAppointment.doctorId) : 'next slot'}
              </span>
            </span>
            <span className="mt-1.5 block truncate text-[11.5px] text-[var(--muted)]">
              {nextAppointment
                ? formatDate(nextAppointment.slotStartAt, nextAppointment.timezone)
                : 'nothing booked ahead'}
            </span>
          </span>
          <ArrowUpRight className="attention-tile__chevron h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Hospital totals">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="portal-figure">
            <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
              {kpi.label}
            </dt>
            <dd className="mt-2 text-[28px] leading-none tracking-[-0.02em] tabular-nums text-[var(--ink)]">
              {kpi.value}
            </dd>
            <span className="mt-2 block text-[11.5px] text-[var(--muted)]">{kpi.note}</span>
          </div>
        ))}
      </dl>

      <div className="mt-6 grid gap-4 xl:grid-cols-12">
        <section className="portal-panel xl:col-span-8" aria-labelledby="recent-title">
          <div className="portal-panel__head">
            <h2 id="recent-title" className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
              Recent appointments
            </h2>
            <Link to="/appointments" className="portal-panel__link">
              View all
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {recentAppointments.length === 0 ? (
            <div className="px-5 py-12">
              <p className="font-serif text-2xl text-[var(--ink)]">No appointments booked yet.</p>
              <p className="mt-2 text-sm text-[var(--muted)]">
                Once a patient books a generated slot, it appears here.
              </p>
            </div>
          ) : (
            <div className="px-5">
              {recentAppointments.map((appointment) => (
                <article
                  key={appointment.id}
                  className="grid gap-3 border-b border-[var(--line)] py-5 last:border-b-0 sm:grid-cols-[7rem_1fr_auto] sm:items-center"
                >
                  <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--muted)]">
                    <p className="text-[var(--ink)]">{formatDate(appointment.slotStartAt, appointment.timezone)}</p>
                    <p className="mt-1 tabular-nums">{formatTime(appointment.slotStartAt, appointment.timezone)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm text-[var(--ink)]">
                      {doctorName(appointment.doctorId)}
                      {doctorSpecialty(appointment.doctorId) ? (
                        <span className="ml-2 font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--coral)]">
                          {doctorSpecialty(appointment.doctorId)}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1 line-clamp-1 text-xs leading-relaxed text-[var(--muted)]">{appointment.reason}</p>
                  </div>
                  <span className={`font-mono text-[9px] uppercase tracking-[0.14em] ${statusTone(appointment.status)}`}>
                    {appointment.status}
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-4 xl:col-span-4">
          <div className="portal-panel">
            <div className="portal-panel__head">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
                <Clock3 className="h-4 w-4 text-[var(--pine)]" aria-hidden="true" />
                Next up
              </h2>
            </div>
            {upcoming.length === 0 ? (
              <p className="px-5 py-6 text-sm leading-relaxed text-[var(--muted)]">
                No upcoming appointments in the schedule.
              </p>
            ) : (
              <ol>
                {upcoming.slice(0, 3).map((appointment) => (
                  <li
                    key={appointment.id}
                    className="border-b border-[var(--line)] px-5 py-4 last:border-b-0"
                  >
                    <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--coral)]">
                      {formatDate(appointment.slotStartAt, appointment.timezone)} · {formatTime(appointment.slotStartAt, appointment.timezone)}
                    </p>
                    <p className="mt-1.5 text-sm text-[var(--ink)]">{doctorName(appointment.doctorId)}</p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-[var(--muted)]">{appointment.reason}</p>
                  </li>
                ))}
              </ol>
            )}
            <Link
              to="/appointments"
              className="flex min-h-11 items-center justify-center border-t border-[var(--line)] text-[12px] font-semibold text-[var(--pine)] transition-colors hover:bg-[var(--stone)]"
            >
              Open appointment desk
            </Link>
          </div>

          <div className="portal-panel">
            <div className="portal-panel__body py-5">
              <p className="eyebrow">Hospital scope</p>
              <p className="mt-3 font-serif text-xl leading-snug text-[var(--ink)]">{hospitalName || 'This hospital'}</p>
              <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                Doctors, schedules, and appointments are isolated to your hospital account.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
