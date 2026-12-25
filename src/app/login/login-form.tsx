"use client";

import { useActionState, useState } from "react";
import { signIn, signUp } from "./actions";

type Mode = "sign-in" | "sign-up";

const MODES: { id: Mode; label: string }[] = [
  { id: "sign-in", label: "Sign in" },
  { id: "sign-up", label: "Sign up" },
];

export function LoginForm() {
  const [mode, setMode] = useState<Mode>("sign-in");

  return (
    <div className="w-full max-w-sm">
      <div className="grid grid-cols-2 border-b border-slate-300">
        {MODES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
            className={`-mb-px cursor-pointer border-b-2 py-3 font-medium outline-offset-2 focus-visible:outline-2 focus-visible:outline-teal-700 ${
              mode === id
                ? "border-teal-800 text-teal-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {/* The key gives each option its own form, so errors never carry over. */}
      <CredentialsForm key={mode} mode={mode} />
    </div>
  );
}

const INPUT =
  "mt-2 block w-full rounded-md border border-slate-400 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/25";

function CredentialsForm({ mode }: { mode: Mode }) {
  const isSignUp = mode === "sign-up";
  const [state, action, pending] = useActionState(
    isSignUp ? signUp : signIn,
    {},
  );

  return (
    <form action={action} className="mt-8 space-y-5">
      <h1 className="text-2xl font-semibold text-slate-900">
        {isSignUp ? "Create your account" : "Sign in to your account"}
      </h1>

      <label className="block text-sm font-medium text-slate-700">
        Traveller email
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          defaultValue={state.email}
          className={INPUT}
        />
      </label>

      <div>
        <label className="block text-sm font-medium text-slate-700">
          Traveller password
          <input
            name="password"
            type="password"
            required
            minLength={isSignUp ? 8 : undefined}
            maxLength={200}
            autoComplete={isSignUp ? "new-password" : "current-password"}
            aria-describedby={isSignUp ? "password-hint" : undefined}
            className={INPUT}
          />
        </label>
        {isSignUp && (
          <p id="password-hint" className="mt-2 text-sm text-slate-600">
            At least 8 characters.
          </p>
        )}
      </div>

      {state.error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {state.error}
        </p>
      )}

      <button
        disabled={pending}
        className="w-full cursor-pointer rounded-md bg-teal-800 py-2.5 font-medium text-white outline-offset-2 hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-teal-700 disabled:cursor-wait disabled:opacity-60"
      >
        {isSignUp ? "Sign up" : "Sign in"}
      </button>
    </form>
  );
}
