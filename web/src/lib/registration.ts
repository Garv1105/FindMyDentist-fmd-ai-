/**
 * Registering a clinic: the four steps, and where each one stands, worked out from what the server has saved.
 * Kept free of React so it can be tested with node --test.
 */
export type As = "owner" | "manager";
export type RegStep = "you" | "clinic" | "dentist" | "proofs" | "send";
export type OwnerStatus = "none" | "unverified" | "pending" | "verified" | "rejected";

export const REG_STEPS: Record<As, RegStep[]> = {
  owner: ["you", "clinic", "proofs", "send"],
  manager: ["clinic", "dentist", "proofs", "send"],
};
export const REG_LABEL: Record<RegStep, string> = { you: "You", clinic: "Your clinic", dentist: "The dentist", proofs: "Clinic proofs", send: "Review and send" };
export const REG_HINT: Record<RegStep, string> = {
  you: "Your dental council registration, degree certificates and an ID check",
  clinic: "Name, address, opening hours, treatments and photos",
  dentist: "Invite the dentist who owns the clinic. They join and send their own check",
  proofs: "A registration or licence, proof of address, a signboard photo and a short video",
  send: "FMD checks the dentist and the clinic together",
};

export type RegState = {
  /** the owner's own dentist check; "none" while a manager's clinic has no owner yet */
  owner: OwnerStatus;
  /** null until the clinic is created */
  clinic: { profileReady: boolean; proofsReady: boolean; sent: boolean } | null;
};
/** done: nothing left to do here. waiting: it's with someone else (FMD). fix: FMD sent it back. */
export type RegMark = "done" | "waiting" | "fix" | "todo";

const dentistMark = (o: OwnerStatus): RegMark => (o === "verified" ? "done" : o === "pending" ? "waiting" : o === "rejected" ? "fix" : "todo");

export function regMark(step: RegStep, s: RegState): RegMark {
  if (step === "you" || step === "dentist") return dentistMark(s.owner);
  if (step === "clinic") return s.clinic?.profileReady ? "done" : "todo";
  if (step === "proofs") return s.clinic?.proofsReady ? "done" : "todo";
  return s.clinic?.sent ? "waiting" : "todo";
}

/** Where to continue: the first step with something left for this person to do. */
export function nextRegStep(as: As, s: RegState): RegStep {
  return REG_STEPS[as].find((k) => ["todo", "fix"].includes(regMark(k, s))) ?? "send";
}
