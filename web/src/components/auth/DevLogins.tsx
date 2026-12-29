"use client";

import { ArrowRight, FlaskConical, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Sheet } from "@/components/app/Sheet";
import { Notice } from "@/components/Page";
import { admin } from "@/lib/adminApi";
import { auth, initials } from "@/lib/fmd";
import { authChanged } from "@/lib/me";

type Account = { key: string; name: string; role: string; to: string };

/**
 * Localhost only: one tap into each of Keshav's seeded test accounts (patient, clinic owner, associate, front desk,
 * dentists in review, FMD Admin). Shows nothing unless /api/dev-logins answers, which it only does with FMD_DEV_LOGINS=1.
 */
export function DevLogins() {
  const router = useRouter();
  const [list, setList] = useState<Account[] | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/dev-logins").then((r) => (r.ok ? r.json() : null), () => null).then(setList);
  }, []);
  if (!list) return null;

  const go = async (a: Account) => {
    setBusy(a.key);
    setErr("");
    try {
      const r = await fetch("/api/dev-logins", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: a.key }) });
      const c = (await r.json()) as { login?: string; password?: string; error?: string };
      if (!r.ok || !c.login || !c.password) throw new Error(c.error ?? "Couldn't get that test account.");
      if (a.key === "admin") {
        const { challenge } = await admin.login(c.login, c.password);
        await new Promise((ok) => setTimeout(ok, 600)); // the code lands in the API log a moment later
        const code = (await (await fetch("/api/dev-logins?code=admin")).json()) as { code?: string; error?: string };
        if (!code.code) throw new Error(code.error ?? "No admin code found.");
        await admin.verify(challenge, code.code);
      } else {
        const res = await auth.loginPassword(c.login, c.password);
        if ("mfa_required" in res) throw new Error("This account has two-step sign-in on; log in with the form instead.");
        authChanged();
      }
      router.replace(a.to);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="mx-auto inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent-soft)]">
        <FlaskConical className="size-4" strokeWidth={1.75} /> Test accounts
      </button>
      {open && (
        <Sheet title="Log in as a test account" onClose={() => setOpen(false)}>
          <div className="grid gap-3">
            <p className="text-[14px] text-ink-3">This computer only: test people on the local FMD server. One tap logs you in.</p>
            {err && <Notice kind="error">{err}</Notice>}
            <ul className="grid gap-2">
              {list.map((a) => (
                <li key={a.key}>
                  <button type="button" disabled={!!busy} onClick={() => void go(a)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-[var(--surface)] p-3 text-left transition-colors hover:border-[rgb(var(--accent-rgb)/0.5)] hover:bg-[rgb(var(--accent-rgb)/0.06)] disabled:opacity-60">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-[12px] font-semibold text-white">
                      {busy === a.key ? <Loader2 className="size-4 animate-spin" strokeWidth={2} /> : initials(a.name.replace(/^Dr\.?\s*/i, ""))}
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[15px] font-semibold text-ink">{a.name}</span>
                      <span className="mt-0.5 block truncate text-[13px] text-ink-3">{a.role}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Sheet>
      )}
    </>
  );
}
