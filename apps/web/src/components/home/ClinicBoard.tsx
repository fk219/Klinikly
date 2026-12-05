import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, RotateCcw } from 'lucide-react';
import { dateKeyInTimeZone, formatTimeInTimeZone, isApiError } from '@app/shared';
import { apiGetDoctorAvailability, apiSearchDoctors, apiSearchHospitals } from '../../api/search';
import type { Doctor, DoctorAvailabilityItem } from '../../types';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DOCTORS = 4;
const MAX_DAYS = 4;

const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

const formatTime = (iso: string, timezone?: string) =>
  formatTimeInTimeZone(iso, timezone ?? 'UTC');

const formatWeekday = (dateKey: string) =>
  new Date(`${dateKey}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  });

const formatDay = (dateKey: string) =>
  new Date(`${dateKey}T00:00:00Z`).toLocaleDateString('en-US', {
    day: '2-digit',
    timeZone: 'UTC',
  });

type BoardRow = {
  doctor: Doctor;
  hospitalName: string;
  cells: Array<{ date: string; slot: DoctorAvailabilityItem | null }>;
};

type BoardState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'empty' }
  | { status: 'ready'; dates: string[]; rows: BoardRow[] };

const buildBoard = (doctors: Doctor[], availabilityByDoctor: DoctorAvailabilityItem[][], hospitals: { id: string; name: string }[]): BoardState => {
  const allDates = Array.from(
    new Set(
      availabilityByDoctor
        .flat()
        .map((slot) => slot.localDate ?? dateKeyInTimeZone(slot.startAt, slot.timezone))
    )
  ).sort();

  if (allDates.length === 0) return { status: 'empty' };

  const dates = allDates.slice(0, MAX_DAYS);

  const rows = doctors.map((doctor, index) => {
    const slots = availabilityByDoctor[index] ?? [];
    const hospital = hospitals.find((item) => item.id === doctor.hospitalId);

    return {
      doctor,
      hospitalName: hospital?.name ?? 'Independent practice',
      cells: dates.map((date) => ({
        date,
        slot:
          slots.find(
            (slot) =>
              (slot.localDate ?? dateKeyInTimeZone(slot.startAt, slot.timezone)) === date
          ) ?? null,
      })),
    };
  });

  return { status: 'ready', dates, rows };
};

const ClinicBoard = () => {
  const [state, setState] = useState<BoardState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const range = useMemo(() => {
    const now = new Date();
    return {
      from: toDateKey(new Date(now.getTime() - DAY_MS)),
      to: toDateKey(new Date(now.getTime() + 8 * DAY_MS)),
    };
  }, []);

  const load = useCallback(async () => {
    setState({ status: 'loading' });

    const [doctorsResponse, hospitalsResponse] = await Promise.all([
      apiSearchDoctors({ page: 1, limit: MAX_DOCTORS }),
      apiSearchHospitals({ page: 1, limit: 50 }),
    ]);

    if (isApiError(doctorsResponse) || doctorsResponse.data.items.length === 0) {
      setState({ status: 'error' });
      return;
    }

    const hospitals = isApiError(hospitalsResponse) ? [] : hospitalsResponse.data.items;
    const doctors = doctorsResponse.data.items.slice(0, MAX_DOCTORS);
    const availability = await Promise.all(
      doctors.map(async (doctor) => {
        const slotsResponse = await apiGetDoctorAvailability(doctor.id, range.from, range.to);
        return isApiError(slotsResponse) ? [] : slotsResponse.data.items;
      })
    );

    setState(buildBoard(doctors, availability, hospitals));
  }, [range.from, range.to]);

  useEffect(() => {
    void load();
    // The first fetch owns the board. Refreshes are explicit so the schedule
    // does not flash while the hospital list re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (attempt === 0) return;
    void load();
  }, [attempt, load]);

  return (
    <div className="clinic-board" aria-live="polite">
      <div className="clinic-board-head">
        <div>
          <p className="eyebrow text-pine">Live schedule / Demo data</p>
          <p className="clinic-board-title">The next four open days.</p>
        </div>
        <Link to="/doctors" className="clinic-board-link">
          Full directory <ArrowUpRight aria-hidden="true" />
        </Link>
      </div>

      {state.status === 'loading' && (
        <div className="clinic-board-skeleton" aria-label="Loading the clinic schedule">
          <div className="clinic-board-skeleton-head" />
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="clinic-board-skeleton-row">
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
          ))}
          <p className="clinic-board-note">Waking the hospital calendar…</p>
        </div>
      )}

      {state.status === 'error' && (
        <div className="clinic-board-message">
          <p className="clinic-board-message-title">The calendar is not answering.</p>
          <p className="clinic-board-message-body">
            The directory still works. Refresh the board, or open a profile and book from there.
          </p>
          <div className="clinic-board-message-actions">
            <button type="button" className="btn btn-outline" onClick={() => setAttempt((value) => value + 1)}>
              <RotateCcw aria-hidden="true" /> Try again
            </button>
            <Link to="/doctors" className="btn btn-primary">
              Browse doctors
            </Link>
          </div>
        </div>
      )}

      {state.status === 'empty' && (
        <div className="clinic-board-message">
          <p className="clinic-board-message-title">No slots in the next seven days.</p>
          <p className="clinic-board-message-body">
            The seeded schedule is between sessions. Open the directory to check every doctor.
          </p>
          <Link to="/doctors" className="btn btn-primary">
            Browse doctors
          </Link>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <div className="clinic-board-grid" role="table" aria-label="Doctor availability by day">
            <div className="clinic-board-corner" role="columnheader">
              <span>Doctor</span>
              <span>Day</span>
            </div>
            {state.dates.map((date, index) => (
              <div
                key={date}
                role="columnheader"
                className={`clinic-board-date${index === 0 ? ' is-soon' : ''}`}
              >
                <span>{formatWeekday(date)}</span>
                <strong>{formatDay(date)}</strong>
                {index === 0 && <i>Soonest</i>}
              </div>
            ))}

            {state.rows.map((row) => (
              <div className="clinic-board-row" role="row" key={row.doctor.id}>
                <div className="clinic-board-doctor" role="rowheader">
                  <span className="clinic-board-avatar" aria-hidden="true">
                    {row.doctor.name
                      .split(' ')
                      .filter(Boolean)
                      .slice(-2)
                      .map((part) => part[0])
                      .join('')}
                  </span>
                  <span className="min-w-0">
                    <span className="clinic-board-name">{row.doctor.name}</span>
                    <span className="clinic-board-meta">
                      {row.doctor.specialty} · {row.hospitalName}
                    </span>
                  </span>
                </div>

                {row.cells.map((cell) => (
                  <div className="clinic-board-cell" role="cell" key={`${row.doctor.id}-${cell.date}`}>
                    {cell.slot ? (
                      <Link
                        to={`/booking/${row.doctor.id}?slot=${encodeURIComponent(cell.slot.startAt)}`}
                        className="clinic-slot"
                        aria-label={`Book ${row.doctor.name} on ${formatWeekday(cell.date)} ${formatDay(cell.date)} at ${formatTime(cell.slot.startAt, cell.slot.timezone)}`}
                      >
                        <span className="clinic-slot-time">{formatTime(cell.slot.startAt, cell.slot.timezone)}</span>
                        <span className="clinic-slot-cta">Book</span>
                      </Link>
                    ) : (
                      <span className="clinic-slot-empty" aria-label="No open slot">
                        —
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>

          <p className="clinic-board-note">
            Seeded availability. A slot is claimed at booking time and can only be booked once.
          </p>

          <div className="clinic-board-mobile">
            {state.rows.map((row) => (
              <article className="clinic-mobile-row" key={`mobile-${row.doctor.id}`}>
                <div className="clinic-mobile-doctor">
                  <span className="clinic-board-avatar" aria-hidden="true">
                    {row.doctor.name
                      .split(' ')
                      .filter(Boolean)
                      .slice(-2)
                      .map((part) => part[0])
                      .join('')}
                  </span>
                  <span className="min-w-0">
                    <span className="clinic-board-name">{row.doctor.name}</span>
                    <span className="clinic-board-meta">
                      {row.doctor.specialty} · {row.hospitalName}
                    </span>
                  </span>
                </div>

                <div className="clinic-mobile-slots">
                  {row.cells.map((cell) => (
                    <div key={`${row.doctor.id}-mobile-${cell.date}`}>
                      {cell.slot ? (
                        <Link
                          to={`/booking/${row.doctor.id}?slot=${encodeURIComponent(cell.slot.startAt)}`}
                          className="clinic-mobile-slot"
                          aria-label={`Book ${row.doctor.name} on ${formatWeekday(cell.date)} ${formatDay(cell.date)} at ${formatTime(cell.slot.startAt, cell.slot.timezone)}`}
                        >
                          <span>
                            {formatWeekday(cell.date)} {formatDay(cell.date)}
                          </span>
                          <strong>{formatTime(cell.slot.startAt, cell.slot.timezone)}</strong>
                          <em>Book</em>
                        </Link>
                      ) : (
                        <span className="clinic-mobile-slot is-empty">
                          <span>
                            {formatWeekday(cell.date)} {formatDay(cell.date)}
                          </span>
                          <strong>—</strong>
                          <em>No slot</em>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default ClinicBoard;
