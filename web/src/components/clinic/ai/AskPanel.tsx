"use client";

import { Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/app/kit";
import { fieldCls } from "@/components/app/Sheet";
import { askClinic } from "@/lib/clinicAsk";
import type { ChatMessage } from "@/sample/manager";
import { todayIst, useClinic } from "../Shell";

export const QUESTIONS = ["How many no-shows this week?", "Revenue this month?", "How many recalls are overdue?", "How busy are the chairs?"];

/** Questions about the clinic, answered from its own figures. The owner's: every answer is a report figure. */
export function AskPanel() {
  const { clinic, branchId } = useClinic();
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (text: string, e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setQ("");
    setChat((c) => [...c, { from: "you", text: text.trim(), at: "" }]);
    const reply = await askClinic(clinic.id, text, { branchId, today: todayIst() }).catch((): ChatMessage => ({ from: "ai", text: "I couldn't get that figure just now. Try again in a moment.", at: "" }));
    setChat((c) => [...c, reply]);
    setBusy(false);
  };
  return (
    <>
      {(chat.length > 0 || busy) && (
        <div className="relative mt-4 flex max-h-[360px] flex-col gap-2 overflow-y-auto" aria-live="polite">
          {chat.map((m, i) => (
            <p key={i} className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] leading-relaxed ${m.from === "you" ? "self-end bg-[var(--accent-soft)] text-ink" : "self-start border border-line text-ink-2"}`}>
              {m.text}
            </p>
          ))}
          {busy && <p className="text-[14px] text-ink-3">Looking at your clinic&apos;s figures…</p>}
        </div>
      )}
      <form onSubmit={(e) => send(q, e)} className="relative mt-4 flex gap-2">
        <label htmlFor="ask-clinic" className="sr-only">
          Ask about your clinic
        </label>
        <input id="ask-clinic" className={`${fieldCls} flex-1`} value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} placeholder="Ask about your clinic…" />
        <Button type="submit" disabled={!q.trim() || busy} aria-label="Send">
          <Send className="size-4" strokeWidth={1.75} />
        </Button>
      </form>
      <div className="relative mt-3 flex flex-wrap gap-2">
        {QUESTIONS.map((s) => (
          <button key={s} type="button" onClick={() => send(s)} className="min-h-11 rounded-full border border-line px-3.5 text-[14px] text-ink-2 hover:border-line-strong hover:text-ink sm:min-h-9">
            {s}
          </button>
        ))}
      </div>
    </>
  );
}
