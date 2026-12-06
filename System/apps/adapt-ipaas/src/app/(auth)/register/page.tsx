"use client";

import Link from "next/link";
import Alert from "@/components/Alert";
import { TextField } from "@/components/FormControls";
import { useRouter } from "next/navigation";
import React, { useState } from "react";

export default function RegisterPage() {
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, name, email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Registration failed");
      } else {
        router.push("/");
        router.refresh();
      }
    } catch (err: any) {
      setError(err.message || "An error occurred during registration.");
    } finally {
      setLoading(false);
    }
  };

  const mismatch = error === "Passwords do not match";
  const pwType = showPassword ? "text" : "password";

  return (
    <div>
      <h1 className="text-2xl font-bold text-ink">Create an account</h1>
      <p className="mt-1 mb-6 text-[16px] text-ink-2">Fill in your details to set up your staff account.</p>

      <form onSubmit={handleRegister} className="flex flex-col gap-5">
        {error && !mismatch && (
          <Alert tone="error" title="We could not create your account">{error}</Alert>
        )}

        <TextField id="username" label="Username" type="text" autoComplete="username"
          value={username} onChange={(e) => setUsername(e.target.value)}
          helper="Letters and numbers, no spaces." required disabled={loading} />
        <TextField id="name" label="Full name" type="text" autoComplete="name"
          value={name} onChange={(e) => setName(e.target.value)} required disabled={loading} />
        <TextField id="email" label="Email address" type="email" autoComplete="email"
          value={email} onChange={(e) => setEmail(e.target.value)}
          helper="Use the email your facility gave you." required disabled={loading} />
        <TextField id="password" label="Password" type={pwType} autoComplete="new-password"
          value={password} onChange={(e) => setPassword(e.target.value)}
          helper="Passwords are case sensitive." required disabled={loading} />
        <TextField id="confirmPassword" label="Confirm password" type={pwType} autoComplete="new-password"
          value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
          error={mismatch ? "The two passwords do not match. Type them again." : undefined}
          required disabled={loading} />

        <label className="flex min-h-[44px] w-fit cursor-pointer items-center gap-3 text-[16px] text-ink">
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(e) => setShowPassword(e.target.checked)}
            className="h-6 w-6 shrink-0 cursor-pointer accent-brand"
          />
          Show password
        </label>

        <button type="submit" disabled={loading} className="ipaas-btn ipaas-btn-primary w-full">
          {loading ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-[16px] text-ink-2">
        Already have an account?{" "}
        <Link href="/login" className="inline-flex min-h-[44px] items-center font-semibold text-brand-hover underline underline-offset-2">
          Sign in
        </Link>
      </p>
    </div>
  );
}
