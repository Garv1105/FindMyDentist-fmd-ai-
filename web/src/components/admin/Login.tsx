"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/app/kit";
import { Field, fieldCls } from "@/components/app/Sheet";
import { AuthCard, OtpStep, PasswordInput, useRun } from "@/components/auth/AuthForms";
import { Notice } from "@/components/Page";
import { admin } from "@/lib/adminApi";

/** Admin sign-in: email + password (POST /admin/auth/login), then the 6-digit code emailed to the admin (/verify). */
export function AdminLogin({ error, onDone }: { error?: string; onDone: () => void }) {
  const { busy, err, run } = useRun();
  const [f, setF] = useState({ email: "", password: "" });
  const [step, setStep] = useState<{ challenge: string; hint: string } | null>(null);
  const start = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const r = await admin.login(f.email.trim(), f.password);
      setStep({ challenge: r.challenge, hint: r.email_hint });
    });
  };
  return (
    <AuthCard title={step ? "Check your email" : "Sign in to FMD Admin"} text={step ? undefined : "For FMD's team only. After your password, we email you a one-time code."}>
      {(err || error) && (
        <div className="mb-4">
          <Notice kind="error">{err || error}</Notice>
        </div>
      )}
      {step ? (
        <OtpStep
          to={step.hint}
          busy={busy}
          run={run}
          onBack={() => setStep(null)}
          onResend={() => admin.resend(step.challenge)}
          onCode={(code) =>
            run(async () => {
              await admin.verify(step.challenge, code);
              onDone();
            })
          }
        />
      ) : (
        <form onSubmit={start} className="grid gap-4">
          <Field label="Work email">
            <input className={`${fieldCls} h-12`} type="email" required autoComplete="username" autoFocus value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </Field>
          <Field label="Password">
            <PasswordInput value={f.password} onChange={(password) => setF({ ...f, password })} autoComplete="current-password" />
          </Field>
          <Button type="submit" disabled={busy || !f.email || !f.password} className="h-12 w-full">
            {busy ? "Checking…" : "Continue"}
          </Button>
          <p className="text-[12.5px] leading-relaxed text-ink-3">No account, or forgot your password? Admin accounts are created and reset on the FMD server by whoever runs it, not here.</p>
        </form>
      )}
    </AuthCard>
  );
}
