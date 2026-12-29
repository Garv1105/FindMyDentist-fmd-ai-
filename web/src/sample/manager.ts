/**
 * FMD Clinic AI manager sample data (roadmap C5): chat, the approval queue (the same AI tasks Home shows), history,
 * scheduled jobs and content drafts. The rule everywhere: FMD Manager drafts and prepares; anything that leaves the
 * clinic (a message, a post) waits for a person to approve it. Nothing here is ever sent.
 */
import { getClinicHome, onReset, requireClinic, type AiTask } from "./clinic.ts";
import { metric } from "./reports.ts";

export type HistoryItem = { id: string; at: string; what: string; by: string; outcome: "approved" | "skipped" | "done" | "edited" };
export type Scheduled = { id: string; title: string; when: string; what: string; needsApproval: boolean; on: boolean };
export type Draft = { id: string; kind: "Instagram post" | "WhatsApp broadcast" | "Blog post"; title: string; body: string; status: "draft" | "approved" | "discarded" };
export type ChatMessage = { from: "you" | "ai"; text: string; at: string };

const SCHEDULED: Scheduled[] = [
  { id: "s-paysheet", title: "Daily payment sheet", when: "Every day, 8:30 am", what: "Totals yesterday's bills by payment mode and flags anything missing.", needsApproval: false, on: true },
  { id: "s-reminders", title: "Appointment reminders", when: "Every day, 6:00 pm", what: "Drafts WhatsApp reminders for tomorrow's unconfirmed patients.", needsApproval: true, on: true },
  { id: "s-recall", title: "Recall list", when: "Mondays, 9:00 am", what: "Lists patients whose 6-month check is due and drafts recall messages.", needsApproval: true, on: true },
  { id: "s-weekly", title: "Weekly summary", when: "Saturdays, 7:00 pm", what: "Totals only: visits, no-shows, revenue, new patients. No patient names.", needsApproval: false, on: true },
];

const DRAFTS: Draft[] = [
  {
    id: "d-insta",
    kind: "Instagram post",
    title: "Why 6-monthly cleanings matter",
    body: "Plaque hardens into tartar in weeks, and brushing can't remove it. A 20-minute scaling every six months keeps gums healthy and catches small problems early. Book on FMD or call us. #SmileStudio #Indiranagar",
    status: "draft",
  },
  {
    id: "d-broadcast",
    kind: "WhatsApp broadcast",
    title: "Diwali hours",
    body: "Smile Studio Dental will be closed on 1 Nov for Diwali and open as usual from 2 Nov. Wishing you and your family a happy Diwali!",
    status: "draft",
  },
];

const HISTORY: HistoryItem[] = [
  { id: "h1", at: "Yesterday, 6:05 pm", what: "Sent 4 appointment reminders (WhatsApp)", by: "Approved by Kavya Menon", outcome: "approved" },
  { id: "h2", at: "Yesterday, 8:30 am", what: "Prepared the daily payment sheet", by: "Ran on schedule", outcome: "done" },
  { id: "h4", at: "7 Nov, 9:00 am", what: "Recall messages to 6 patients", by: "Skipped by Dr. Ananya Rao", outcome: "skipped" },
];

/* in-memory changes, reset with the rest of the sample */
const scheduleOn = new Map<string, boolean>();
const draftState = new Map<string, Draft["status"]>();
const draftBody = new Map<string, string>();
const history: HistoryItem[] = [];
const chats: ChatMessage[] = [];
onReset.push(() => {
  scheduleOn.clear();
  draftState.clear();
  draftBody.clear();
  history.length = 0;
  chats.length = 0;
});

const nowLabel = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(11, 16);

export async function getManager(clinicId: string, opts: { branchId: string; date: string }) {
  requireClinic(clinicId);
  const home = await getClinicHome(clinicId, opts);
  return {
    queue: home.tasks,
    scheduled: SCHEDULED.map((s) => ({ ...s, on: scheduleOn.get(s.id) ?? s.on })),
    drafts: DRAFTS.map((d) => ({ ...d, status: draftState.get(d.id) ?? d.status, body: draftBody.get(d.id) ?? d.body })),
    history: [...history, ...HISTORY],
    chat: [...chats],
  };
}

/** Records an approval-queue decision in the history (the decision itself goes through clinic.ts decideAiTask). */
export function logDecision(task: AiTask, by: string) {
  if (task.status !== "approved" && task.status !== "skipped") return;
  history.unshift({ id: `h-${task.id}-${history.length}`, at: `Today, ${nowLabel()}`, what: task.title, by: `${task.status === "approved" ? "Approved" : "Skipped"} by ${by}`, outcome: task.status });
}

export async function toggleScheduled(clinicId: string, id: string) {
  requireClinic(clinicId);
  const s = SCHEDULED.find((x) => x.id === id);
  if (!s) throw new Error("Scheduled task not found");
  scheduleOn.set(id, !(scheduleOn.get(id) ?? s.on));
}

export async function setDraft(clinicId: string, id: string, change: { status?: Draft["status"]; body?: string }, by: string) {
  requireClinic(clinicId);
  const d = DRAFTS.find((x) => x.id === id);
  if (!d) throw new Error("Draft not found");
  if (change.body !== undefined) draftBody.set(id, change.body.trim());
  if (change.status) {
    draftState.set(id, change.status);
    if (change.status === "approved") history.unshift({ id: `h-${id}`, at: `Today, ${nowLabel()}`, what: `${d.kind}: ${d.title} (ready to post)`, by: `Approved by ${by}`, outcome: draftBody.has(id) ? "edited" : "approved" });
  }
}

type Span = { from: string; to: string };
type Figure = { value: number | null; numerator?: number; denominator?: number; byValue?: number | null };

/**
 * The chat answers from the clinic's own figures (the same METRICS the reports use), so it never invents a number.
 * shortcut: keyword matching over a few questions; the real assistant uses the AI adapter with these as tools.
 */
export async function answer(question: string, { today, figure, live = false }: { today: string; figure: (id: string, period: Span) => Promise<Figure>; live?: boolean }): Promise<string> {
  const q = question.toLowerCase();
  const week = { from: shift(today, -6), to: today };
  const month = { from: `${today.slice(0, 8)}01`, to: today };
  const rupees = (n: number | null) => `₹${(n ?? 0).toLocaleString("en-IN")}`;
  const many = (n: number | null, one: string, more: string) => `${n ?? 0} ${n === 1 ? one : more}`;
  if (/no.?show/.test(q)) {
    const m = await figure("noShowRate", week);
    return m.value === null ? "No visits were due in the last 7 days." : `In the last 7 days the no-show rate was ${m.value}% (${m.numerator} of ${m.denominator}). The No-shows report shows who and why.`;
  }
  if (/diagnos|prescri|medicine|dosage/.test(q)) return "I can't advise on diagnosis or treatment; that stays with your dentists. I can help with the schedule, recalls and reports.";
  if (/pending|unfinished|not started/.test(q)) {
    const m = await figure("pendingValue", { from: shift(today, -365), to: today });
    return `Treatment patients agreed to in the last 12 months but haven't finished or booked comes to about ${rupees(m.value)} (estimates). Pending treatment in Reports lists them.`;
  }
  if (/accept/.test(q)) {
    const m = await figure("caseAcceptance", month);
    return m.value === null ? "No treatment plans were presented this month." : `Patients accepted ${m.value}% of the plan items presented this month (${m.numerator} of ${m.denominator}).`;
  }
  if (/revenue|collect|earn|money/.test(q)) {
    const m = await figure("netRevenue", month);
    return `Net revenue this month so far is ${rupees(m.value)} (paid bills, after discounts${live ? " and credit notes" : ""}, without GST).`;
  }
  if (/new patient/.test(q)) {
    const m = await figure("newPatients", month);
    return `${many(m.value, "new patient", "new patients")} this month so far. New by source in Reports shows where they came from.`;
  }
  if (/recall|overdue/.test(q)) {
    const m = await figure("recallOverdue", month);
    return `${many(m.value, "recall is", "recalls are")} overdue. ${live ? "Tasks has the call list." : "I can draft recall messages; you approve them before anything is sent."}`;
  }
  if (/utili[sz]ation|busy|chair/.test(q)) {
    const m = await figure("chairUtilisation", week);
    return m.value === null ? live ? "I can't work that out yet. Add your chairs and opening hours in Settings first." : "No open hours in the last 7 days." : `Chairs were ${m.value}% used in the last 7 days.`;
  }
  if (/remind|message|whatsapp|send/.test(q))
    return live ? "I can't send messages. Requests waiting for an answer are in Calendar, and patients to call are in Tasks." : "I can draft that. It will appear in the approval queue, and nothing is sent until someone approves it.";
  if (/treat/.test(q)) return "I can't advise on diagnosis or treatment; that stays with your dentists. I can help with the schedule, recalls and reports.";
  return `I can answer questions about no-shows, revenue, new patients, recalls, case acceptance, pending treatment and chair use${live ? "." : ", and draft reminders or recall messages for your approval."}`;
}

export async function ask(clinicId: string, question: string, opts: { branchId: string; today: string }): Promise<ChatMessage> {
  requireClinic(clinicId);
  const text = await answer(question, { today: opts.today, figure: (id, p) => metric(clinicId, id, { ...p, branchId: opts.branchId }) });
  const at = nowLabel();
  chats.push({ from: "you", text: question.trim(), at }, { from: "ai", text, at });
  return { from: "ai", text, at };
}

const shift = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
