'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

interface DatePickerProps {
  id: string;
  label: string;
  /** Selected day as YYYY-MM-DD, or '' when nothing is selected. */
  value: string;
  onChange: (value: string) => void;
  /** URL returning `{ success, data: { 'YYYY-MM-DD': count } }` for a YYYY-MM month; shown as day badges. */
  countsUrl?: (month: string) => string;
  invalid?: boolean;
  describedBy?: string;
  /** Which edge of the field the calendar lines up with. */
  popoverClassName?: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const NO_COUNTS: Record<string, number> = {};

// All date math is done in UTC on YYYY-MM-DD strings, so the viewer's timezone cannot shift a day.
const toDay = (date: Date) => date.toISOString().slice(0, 10);
const parseDay = (day: string) => new Date(`${day}T00:00:00Z`);
const format = (day: string, options: Intl.DateTimeFormatOptions) =>
  parseDay(day).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });

function addDays(day: string, amount: number): string {
  const date = parseDay(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return toDay(date);
}

/** Moves by whole months, keeping the day of month where possible (Jan 31 + 1 month = Feb 28). */
function addMonths(day: string, amount: number): string {
  const date = parseDay(day);
  const dayOfMonth = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + amount);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(dayOfMonth, last));
  return toDay(date);
}

/** The weeks (Sunday first) needed to show a month, including the neighbouring months' days. */
function monthWeeks(month: string): string[][] {
  const first = `${month}-01`;
  const weeks: string[][] = [];
  let day = addDays(first, -parseDay(first).getUTCDay());
  do {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
    day = addDays(day, 7);
  } while (day.startsWith(month));
  return weeks;
}

const todayInManila = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

function Chevron({ points }: { points: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points={points} />
    </svg>
  );
}

/** Date field that opens a month calendar; days with records are outlined and show a count badge. */
export default function DatePicker({ id, label, value, onChange, countsUrl, invalid, describedBy, popoverClassName = 'left-0' }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  /** The keyboard-focusable day; its month is the one on screen. */
  const [cursor, setCursor] = useState('');
  const [loaded, setLoaded] = useState<{ url: string; counts: Record<string, number> }>({ url: '', counts: NO_COUNTS });

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cursorRef = useRef<HTMLButtonElement>(null);
  const shouldFocusDay = useRef(false);

  const month = cursor.slice(0, 7);
  const url = open && countsUrl ? countsUrl(month) : '';
  const counts = loaded.url === url ? loaded.counts : NO_COUNTS;

  useEffect(() => {
    if (!url) return;
    let mounted = true;
    fetch(url)
      .then(res => res.json())
      .then(body => { if (mounted && body.success) setLoaded({ url, counts: body.data }); })
      .catch(() => { /* Badges are optional: the calendar still works without them. */ });
    return () => { mounted = false; };
  }, [url]);

  useEffect(() => {
    if (open && shouldFocusDay.current) {
      shouldFocusDay.current = false;
      cursorRef.current?.focus();
    }
  }, [open, cursor]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const toggle = () => {
    if (!open) {
      setLoaded({ url: '', counts: NO_COUNTS });
      setCursor(value || todayInManila());
      shouldFocusDay.current = true;
    }
    setOpen(!open);
  };

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const select = (day: string) => {
    if (day !== value) onChange(day);
    close();
  };

  const handleGridKeyDown = (event: KeyboardEvent) => {
    const weekday = parseDay(cursor).getUTCDay();
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => addDays(cursor, -weekday),
      End: () => addDays(cursor, 6 - weekday),
      PageUp: () => addMonths(cursor, -1),
      PageDown: () => addMonths(cursor, 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    shouldFocusDay.current = true;
    setCursor(move());
  };

  const navClass = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-line-strong text-ink hover:bg-lavender';

  return (
    <div
      ref={containerRef}
      className="relative min-w-0"
      onKeyDown={event => { if (open && event.key === 'Escape') { event.preventDefault(); close(); } }}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={id} className="mb-1 block text-[16px] font-semibold text-ink">{label}</label>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${value ? format(value, { dateStyle: 'long' }) : 'not set'}`}
        aria-describedby={describedBy}
        onClick={toggle}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border bg-surface px-3 py-2 text-left text-[16px] leading-6 ${
          invalid ? 'border-danger-bd' : open ? 'border-focus ring-2 ring-focus/20' : 'border-line-input hover:border-ink'
        } ${value ? 'text-ink' : 'text-ink-2'}`}
      >
        <span className="truncate">{value ? format(value, { dateStyle: 'medium' }) : 'Select date'}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-ink">
          <rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`Choose ${label}`}
          className={`animate-slide-up absolute z-50 mt-1.5 w-[324px] max-w-[calc(100vw-2rem)] rounded-xl border border-line-strong bg-surface p-1.5 shadow-lg ${popoverClassName}`}
        >
          <div className="flex items-center justify-between gap-2">
            <button type="button" aria-label="Previous month" onClick={() => setCursor(addMonths(cursor, -1))} className={navClass}>
              <Chevron points="15 18 9 12 15 6" />
            </button>
            <p aria-live="polite" className="text-[18px] font-bold text-ink">{format(cursor, { month: 'long', year: 'numeric' })}</p>
            <button type="button" aria-label="Next month" onClick={() => setCursor(addMonths(cursor, 1))} className={navClass}>
              <Chevron points="9 18 15 12 9 6" />
            </button>
          </div>

          <table role="grid" className="mt-1 w-full table-fixed border-collapse" onKeyDown={handleGridKeyDown}>
            <thead>
              <tr>
                {WEEKDAYS.map(name => <th key={name} scope="col" className="py-1.5 text-center text-[14px] font-bold text-ink-2">{name}</th>)}
              </tr>
            </thead>
            <tbody>
              {monthWeeks(month).map(week => (
                <tr key={week[0]}>
                  {week.map(day => {
                    const inMonth = day.startsWith(month);
                    const count = inMonth ? counts[day] ?? 0 : 0;
                    const selected = day === value;
                    return (
                      <td key={day} aria-selected={selected} className="p-0.5 text-center">
                        <button
                          ref={day === cursor ? cursorRef : undefined}
                          type="button"
                          tabIndex={day === cursor ? 0 : -1}
                          aria-label={`${format(day, { dateStyle: 'long' })}${count ? `, ${count} transaction${count === 1 ? '' : 's'}` : ''}`}
                          aria-current={day === todayInManila() ? 'date' : undefined}
                          onClick={() => select(day)}
                          className={`flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-lg text-[16px] leading-5 ${
                            selected
                              ? 'border-[3px] border-brand bg-brand-tint font-bold text-ink'
                              : count
                                ? 'border border-line-input font-bold text-ink hover:bg-lavender'
                                : `border border-transparent hover:bg-lavender ${inMonth ? 'text-ink' : 'text-ink-2'}`
                          }`}
                        >
                          {parseDay(day).getUTCDate()}
                          {count > 0 && (
                            <span aria-hidden="true" className="min-w-[18px] rounded-full bg-brand px-1 text-[13px] font-bold leading-[18px] text-white">
                              {count > 99 ? '99+' : count}
                            </span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
