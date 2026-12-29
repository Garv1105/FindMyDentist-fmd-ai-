import { answer, ask, type ChatMessage } from "@/sample/manager";
import { DEMO_MODE } from "@/toggle";
import { insights } from "./api/insights";

/** FMD AI in FMD Clinic: the demo answers from the sample clinic, live from the clinic's own figures on the backend. */
export const askClinic = async (clinicId: string, question: string, opts: { branchId: string; today: string }): Promise<ChatMessage> =>
  DEMO_MODE
    ? ask(clinicId, question, opts)
    : { from: "ai", at: "", text: await answer(question, { today: opts.today, live: true, figure: (id, p) => insights.figure(clinicId, id, { start: p.from, end: p.to }) }) };
