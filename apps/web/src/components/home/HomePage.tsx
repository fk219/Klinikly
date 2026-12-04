import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowDown, ArrowUpRight, CalendarDays, Clock3, ShieldCheck } from 'lucide-react';
import ClinicBoard from './ClinicBoard';

const specialties = [
  { name: 'Cardiology', note: 'Heart and vascular care', index: '01' },
  { name: 'Neurology', note: 'Brain and nervous system', index: '02' },
  { name: 'Dermatology', note: 'Skin, hair, and nails', index: '03' },
  { name: 'Orthopedics', note: 'Bones, joints, and mobility', index: '04' },
];

const steps = [
  {
    time: '08:00',
    title: 'Find a specialist',
    body: 'Search by name or specialty. Every profile lists the hospital and the consultation fee.',
  },
  {
    time: '08:30',
    title: 'Pick a real slot',
    body: 'The calendar reads generated availability from the hospital schedule, not a request form.',
  },
  {
    time: '09:00',
    title: 'Keep the appointment',
    body: 'The slot is claimed atomically. Cancel it and the time returns to the schedule.',
  },
];

const LiveClock = () => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const time = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  return (
    <div className="clinic-live">
      <span className="clinic-live-dot" aria-hidden="true" />
      <span className="clinic-live-label">Local time</span>
      <time className="clinic-live-clock" dateTime={now.toISOString()} aria-label={`Your local time is ${time}`}>
        {time}
      </time>
    </div>
  );
};

const BigClock = () => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const hours = now.getHours() % 12;
  const minutes = now.getMinutes();
  const hourAngle = hours * 30 + minutes * 0.5;
  const minuteAngle = minutes * 6;

  return (
    <svg className="clinic-clock-face" viewBox="0 0 400 400" aria-hidden="true">
      <circle cx="200" cy="200" r="190" fill="none" stroke="currentColor" strokeOpacity="0.15" />
      <circle cx="200" cy="200" r="156" fill="none" stroke="currentColor" strokeOpacity="0.08" />
      {Array.from({ length: 12 }).map((_, index) => {
        const angle = (index * 30 * Math.PI) / 180;
        const x1 = 200 + Math.sin(angle) * 176;
        const y1 = 200 - Math.cos(angle) * 176;
        const x2 = 200 + Math.sin(angle) * 184;
        const y2 = 200 - Math.cos(angle) * 184;
        return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeOpacity="0.3" />;
      })}
      <line
        x1="200"
        y1="200"
        x2={200 + Math.sin((hourAngle * Math.PI) / 180) * 100}
        y2={200 - Math.cos((hourAngle * Math.PI) / 180) * 100}
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1="200"
        y1="200"
        x2={200 + Math.sin((minuteAngle * Math.PI) / 180) * 150}
        y2={200 - Math.cos((minuteAngle * Math.PI) / 180) * 150}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="200" cy="200" r="7" fill="currentColor" />
    </svg>
  );
};

export const HomePage = () => {
  const { hash } = useLocation();

  useEffect(() => {
    if (hash !== '#how') return undefined;

    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById('how');
      if (!target) return;
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [hash]);

  return (
    <div className="clinic-home">
      <section className="clinic-hero" aria-labelledby="home-title">
        <div className="container-editorial">
          <div className="clinic-hero-head">
            <p className="eyebrow">Appointments / Multi-tenant care</p>
            <LiveClock />
          </div>

          <div className="clinic-hero-grid">
            <div className="clinic-hero-copy">
              <h1 id="home-title" className="clinic-title">
                Care,
                <em>scheduled.</em>
              </h1>

              <p className="clinic-lede">
                Compare specialists, see availability read straight from the hospital schedule, and
                claim a time that can only belong to one patient.
              </p>

              <div className="clinic-actions">
                <Link to="/doctors" className="btn btn-primary">
                  <CalendarDays aria-hidden="true" />
                  Find a doctor
                </Link>
                <a href="#how" className="btn btn-outline">
                  How booking works
                  <ArrowDown aria-hidden="true" />
                </a>
              </div>

              <div className="clinic-facts">
                <div>
                  <span className="clinic-fact-icon">
                    <Clock3 aria-hidden="true" />
                  </span>
                  <span>
                    <strong>Real slots</strong>
                    <em>Generated from hospital schedules.</em>
                  </span>
                </div>
                <div>
                  <span className="clinic-fact-icon">
                    <ShieldCheck aria-hidden="true" />
                  </span>
                  <span>
                    <strong>One booking</strong>
                    <em>A slot can only be claimed once.</em>
                  </span>
                </div>
              </div>
            </div>

            <ClinicBoard />
          </div>
        </div>
      </section>

      <div className="clinic-ticker" aria-hidden="true">
        <div className="clinic-ticker-track">
          {Array.from({ length: 2 }).map((_, group) => (
            <span key={group}>
              <b>08:00</b> Cardiology
              <i>✳</i>
              <b>09:30</b> Neurology
              <i>✳</i>
              <b>11:00</b> Dermatology
              <i>✳</i>
              <b>14:30</b> Orthopedics
              <i>✳</i>
              <b>16:00</b> Follow-ups
              <i>✳</i>
            </span>
          ))}
        </div>
      </div>

      <section id="how" className="clinic-how" aria-labelledby="how-title">
        <div className="container-editorial">
          <div className="clinic-how-head">
            <div>
              <p className="eyebrow">The booking rail</p>
              <h2 id="how-title" className="clinic-h2">
                Three steps,
                <em>one honest calendar.</em>
              </h2>
            </div>
            <p className="clinic-how-note">
              No callback queue. No “we will confirm your request.” The time you choose is the time
              that is held.
            </p>
          </div>

          <ol className="clinic-rail">
            {steps.map((step) => (
              <li key={step.title}>
                <span className="clinic-rail-time">{step.time}</span>
                <span className="clinic-rail-dot" aria-hidden="true" />
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="clinic-index-section" aria-labelledby="specialties-title">
        <div className="container-editorial">
          <div className="clinic-index-head">
            <div>
              <p className="eyebrow">Specialties</p>
              <h2 id="specialties-title" className="clinic-h2">
                Start with the
                <em>right specialist.</em>
              </h2>
            </div>
            <Link to="/doctors" className="clinic-text-link">
              View all doctors <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>

          <div className="clinic-index">
            {specialties.map((specialty) => (
              <Link
                key={specialty.name}
                to={`/doctors?specialty=${encodeURIComponent(specialty.name)}`}
                className="clinic-index-row"
              >
                <span className="clinic-index-number">{specialty.index}</span>
                <span className="clinic-index-name">{specialty.name}</span>
                <span className="clinic-index-note">{specialty.note}</span>
                <span className="clinic-index-arrow">
                  View doctors <ArrowUpRight aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="platform" className="clinic-console-section" aria-labelledby="platform-title">
        <div className="container-editorial">
          <div className="clinic-console-head">
            <div>
              <p className="eyebrow text-canvas/50">For hospitals</p>
              <h2 id="platform-title" className="clinic-h2">
                Two sides of
                <em>one appointment.</em>
              </h2>
            </div>
            <p>
              The patient app and the hospital portal share the same schedule model. That is what
              makes the booking real.
            </p>
          </div>

          <div className="clinic-console">
            <div className="clinic-console-panel">
              <span className="clinic-console-label">Patient app / 01</span>
              <h3>Claim a time.</h3>
              <ul>
                <li>Search by specialty</li>
                <li>See live availability</li>
                <li>Book and cancel appointments</li>
              </ul>
              <Link to="/doctors" className="clinic-console-link">
                Open the patient app <ArrowUpRight aria-hidden="true" />
              </Link>
            </div>

            <div className="clinic-console-divider" aria-hidden="true">
              <span>Same schedule</span>
            </div>

            <div className="clinic-console-panel">
              <span className="clinic-console-label">Hospital portal / 02</span>
              <h3>Own the calendar.</h3>
              <ul>
                <li>Doctor and profile management</li>
                <li>Weekly schedule templates</li>
                <li>Slot generation and blocking</li>
              </ul>
              <Link to="/auth" className="clinic-console-link">
                Sign in to the portal <ArrowUpRight aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="clinic-cta" aria-labelledby="cta-title">
        <div className="container-editorial clinic-cta-grid">
          <div className="clinic-cta-copy">
            <p className="eyebrow">Seeded demo data</p>
            <h2 id="cta-title" className="clinic-h2">
              Open the
              <em>calendar.</em>
            </h2>
            <p>
              Create a demo patient account and book from the seeded hospital schedule. Do not enter
              personal or medical information.
            </p>
            <div className="clinic-actions">
              <Link to="/doctors" className="btn btn-primary">
                Find a doctor
              </Link>
              <Link to="/auth" className="btn btn-outline">
                Create a patient account
              </Link>
            </div>
          </div>
          <div className="clinic-cta-clock">
            <BigClock />
            <span>Klinikly / Care, scheduled</span>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
