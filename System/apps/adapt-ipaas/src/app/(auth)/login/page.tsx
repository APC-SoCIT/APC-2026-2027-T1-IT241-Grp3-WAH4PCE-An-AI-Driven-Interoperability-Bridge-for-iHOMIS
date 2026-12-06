"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState, useEffect } from "react";
import Alert from "@/components/Alert";
import { TextField } from "@/components/FormControls";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
  const [remainingTime, setRemainingTime] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const router = useRouter();

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (lockoutUntil) {
      interval = setInterval(() => {
        const timeLeft = Math.ceil((lockoutUntil - Date.now()) / 1000);
        if (timeLeft <= 0) {
          setLockoutUntil(null);
          setRemainingTime(0);
          setAttempts(0);
          setErrorMessage("");
        } else {
          setRemainingTime(timeLeft);
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [lockoutUntil]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutUntil) return;

    setLoading(true);
    setErrorMessage("");

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      if (res.ok) {
        router.push("/");
        router.refresh();
      } else {
        const data = await res.json();
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);

        if (newAttempts >= 3) {
          setLockoutUntil(Date.now() + 10000);
          setErrorMessage("Too many failed attempts. Please try again in 10 seconds.");
        } else {
          setErrorMessage(data.error || `Invalid credentials. ${3 - newAttempts} attempts remaining.`);
        }
      }
    } catch (error) {
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      if (newAttempts >= 3) {
        setLockoutUntil(Date.now() + 10000);
        setErrorMessage("Too many failed attempts. Please try again in 10 seconds.");
      } else {
        setErrorMessage(`An error occurred. ${3 - newAttempts} attempts remaining.`);
      }
    } finally {
      setLoading(false);
    }
  };

  const isLocked = lockoutUntil !== null;
  const hasError = errorMessage !== "";

  return (
    <div>
      <h1 className="text-2xl font-bold text-ink">Sign in to ADAPT iPaaS</h1>
      <p className="mt-1 mb-6 text-[16px] text-ink-2">
        Use the email or ID your facility gave you. Your account decides what you can see.
      </p>

      <form onSubmit={handleLogin} className="flex flex-col gap-5">
        {hasError && (
          <Alert tone="error" title="We could not sign you in">
            {errorMessage}
            {isLocked && remainingTime > 0 && (
              <span className="mt-1 block font-bold">Try again in {remainingTime} seconds.</span>
            )}
          </Alert>
        )}

        <TextField
          id="email"
          label="Staff email or ID"
          type="text"
          autoComplete="username"
          placeholder="name@facility.ph or staff ID"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          helper="Use the email or ID your facility gave you."
          invalid={hasError}
          required
          disabled={loading || isLocked}
        />
        <TextField
          id="password"
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          helper="Passwords are case sensitive."
          invalid={hasError}
          required
          disabled={loading || isLocked}
        />

        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <label className="flex min-h-[44px] w-fit cursor-pointer items-center gap-3 text-[16px] text-ink">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(e) => setShowPassword(e.target.checked)}
              className="h-6 w-6 shrink-0 cursor-pointer accent-brand"
            />
            Show password
          </label>
          <Link
            href="/forgot-password"
            className="inline-flex min-h-[44px] items-center text-[16px] font-semibold text-brand-hover underline underline-offset-2"
          >
            Forgot password?
          </Link>
        </div>

        <button type="submit" disabled={loading || isLocked} className="ipaas-btn ipaas-btn-primary w-full">
          {loading ? "Signing in…" : isLocked ? `Locked (${remainingTime}s)` : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-[16px] text-ink-2">
        No account yet? Ask your facility administrator to set one up.
      </p>
    </div>
  );
}
