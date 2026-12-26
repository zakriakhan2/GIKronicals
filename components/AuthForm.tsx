"use client";

import Link from "next/link";
import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { loginAction, registerAction, type AuthState } from "@/app/actions/auth";
import { SOCIETY_CATEGORIES, SOCIETY_CATEGORY_LABELS, type Role } from "@/lib/constants";

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full">
      {pending ? "Please wait..." : children}
    </button>
  );
}

const DEMOS = [
  { label: "Student demo", email: "student@giki.edu.pk", password: "student123" },
  { label: "Society demo (ACM)", email: "acm@giki.edu.pk", password: "society123" },
];

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const isLogin = mode === "login";
  const [state, action] = useFormState<AuthState, FormData>(isLogin ? loginAction : registerAction, undefined);
  const [role, setRole] = useState<Role>("STUDENT");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="w-full max-w-md">
      <h1 className="text-2xl font-semibold">{isLogin ? "Sign in to Gikronicles" : "Create your account"}</h1>
      <p className="mt-2 text-sm text-slate-400">
        {isLogin ? "Pick up where you left off." : "Choose the account type that fits you. It can't be changed later."}
      </p>

      <form action={action} className="mt-6 space-y-4">
        {!isLogin && (
          <fieldset>
            <legend className="label">I am a</legend>
            <div className="grid grid-cols-2 gap-2">
              {(["STUDENT", "SOCIETY"] as Role[]).map((r) => (
                <label key={r}
                  className={`cursor-pointer rounded-lg border px-3 py-2.5 text-center text-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-brand-light ${
                    role === r ? "border-brand bg-brand/15 text-brand-light" : "border-navy-600 text-slate-300 hover:bg-navy-800"}`}>
                  <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="sr-only" />
                  {r === "STUDENT" ? "Student" : "Society"}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {!isLogin && (
          <div>
            <label htmlFor="name" className="label">{role === "SOCIETY" ? "Society name" : "Full name"}</label>
            <input id="name" name="name" required autoComplete={role === "SOCIETY" ? "organization" : "name"} className="input"
              placeholder={role === "SOCIETY" ? "e.g. GIKI Chess Society" : "e.g. Ayesha Khan"} />
          </div>
        )}

        {!isLogin && role === "SOCIETY" && (
          <div>
            <label htmlFor="category" className="label">Society type</label>
            <select id="category" name="category" defaultValue="ARTS_MEDIA_COMMUNITY" className="input">
              {SOCIETY_CATEGORIES.map((c) => <option key={c} value={c}>{SOCIETY_CATEGORY_LABELS[c]}</option>)}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className="input"
            placeholder="you@giki.edu.pk" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>

        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" name="password" type="password" required minLength={isLogin ? undefined : 8}
            autoComplete={isLogin ? "current-password" : "new-password"} className="input"
            placeholder={isLogin ? "Your password" : "At least 8 characters"} value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </div>

        {state?.error && (
          <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{state.error}</p>
        )}

        <Submit>{isLogin ? "Sign in" : "Create account"}</Submit>
      </form>

      {isLogin && (
        <div className="mt-6 rounded-xl border border-navy-600/70 bg-navy-900 p-4">
          <p className="text-sm font-medium text-white">Try a demo account</p>
          <p className="mt-1 text-xs text-slate-400">Fills the form for you. Then press Sign in.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMOS.map((d) => (
              <button key={d.email} type="button" className="btn-ghost px-3 py-1.5 text-xs"
                onClick={() => { setEmail(d.email); setPassword(d.password); }}>
                {d.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="mt-6 text-sm text-slate-400">
        {isLogin ? "New to Gikronicles? " : "Already have an account? "}
        <Link href={isLogin ? "/register" : "/login"} className="font-medium text-brand-light underline-offset-4 hover:underline">
          {isLogin ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </div>
  );
}
