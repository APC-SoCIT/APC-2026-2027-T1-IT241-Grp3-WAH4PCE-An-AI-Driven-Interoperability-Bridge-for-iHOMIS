'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

export interface DropdownOption {
  value: string;
  label: string;
}

interface DropdownSelectProps {
  id: string;
  label: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  helper?: string;
  error?: string;
}

/** Accessible custom dropdown matching ADAPT iPaaS design tokens, with keyboard nav and click-outside dismissal. */
export default function DropdownSelect({
  id,
  label,
  value,
  options,
  onChange,
  disabled = false,
  helper,
  error,
}: DropdownSelectProps) {
  const [open, setOpen] = useState(false);
  const selectedIndex = Math.max(
    0,
    options.findIndex(opt => opt.value === value),
  );
  const [activeIndex, setActiveIndex] = useState(selectedIndex);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);

  const selectedOption = options[selectedIndex] ?? options[0];

  // Sync highlighted option whenever the menu opens or value changes externally
  useEffect(() => {
    if (open) {
      setActiveIndex(selectedIndex);
    }
  }, [open, selectedIndex]);

  // Dismiss on click/tap outside
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open]);

  // Keep active option scrolled into view when navigating by keyboard
  useEffect(() => {
    if (!open) return;
    const activeEl = listboxRef.current?.children[activeIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const selectOption = (opt: DropdownOption) => {
    if (opt.value !== value) {
      onChange(opt.value);
    }
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        if (!open) {
          setOpen(true);
          setActiveIndex(selectedIndex);
        } else {
          setActiveIndex(prev => (prev + 1) % options.length);
        }
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        if (!open) {
          setOpen(true);
          setActiveIndex(selectedIndex);
        } else {
          setActiveIndex(prev => (prev - 1 + options.length) % options.length);
        }
        break;
      }
      case 'Home': {
        if (open) {
          event.preventDefault();
          setActiveIndex(0);
        }
        break;
      }
      case 'End': {
        if (open) {
          event.preventDefault();
          setActiveIndex(options.length - 1);
        }
        break;
      }
      case 'Enter':
      case ' ': {
        event.preventDefault();
        if (!open) {
          setOpen(true);
          setActiveIndex(selectedIndex);
        } else if (options[activeIndex]) {
          selectOption(options[activeIndex]);
        }
        break;
      }
      case 'Escape': {
        if (open) {
          event.preventDefault();
          setOpen(false);
          triggerRef.current?.focus();
        }
        break;
      }
      case 'Tab': {
        if (open) {
          setOpen(false);
        }
        break;
      }
    }
  };

  const labelId = `${id}-label`;
  const listboxId = `${id}-listbox`;

  return (
    <div ref={containerRef} className="relative min-w-0">
      <label
        id={labelId}
        htmlFor={id}
        className="mb-1 block text-[16px] font-semibold text-ink"
      >
        {label}
      </label>

      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelId}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && options[activeIndex] ? `${id}-option-${activeIndex}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || helper ? `${id}-msg` : undefined}
        onClick={() => !disabled && setOpen(prev => !prev)}
        onKeyDown={handleKeyDown}
        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border bg-surface px-3 py-2 text-left text-[16px] leading-6 text-ink transition-colors disabled:cursor-not-allowed disabled:bg-disabled disabled:text-ink-2 ${
          error
            ? 'border-danger-bd'
            : open
              ? 'border-focus ring-2 ring-focus/20'
              : 'border-line-input hover:border-ink'
        }`}
      >
        <span className="truncate">{selectedOption?.label}</span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 text-ink transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <ul
          ref={listboxRef}
          id={listboxId}
          role="listbox"
          aria-labelledby={labelId}
          tabIndex={-1}
          className="animate-slide-up absolute left-0 right-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-line-soft bg-surface p-1.5 shadow-lg ring-1 ring-ink/5"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isActive = idx === activeIndex;
            return (
              <li
                key={opt.value}
                id={`${id}-option-${idx}`}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={e => {
                  // Prevent trigger blur before selection runs
                  e.preventDefault();
                }}
                onClick={() => selectOption(opt)}
                className={`flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-[15px] leading-5 transition-colors ${
                  isSelected
                    ? isActive
                      ? 'bg-brand-tint font-semibold text-brand-hover'
                      : 'bg-brand-tint/70 font-semibold text-brand-hover'
                    : isActive
                      ? 'bg-lavender text-ink'
                      : 'text-ink hover:bg-lavender'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="shrink-0 text-brand"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error ? (
        <p id={`${id}-msg`} className="mt-1 text-[14px] font-medium text-danger-fg">{error}</p>
      ) : helper ? (
        <p id={`${id}-msg`} className="mt-1 text-[14px] text-ink-2">{helper}</p>
      ) : null}
    </div>
  );
}
