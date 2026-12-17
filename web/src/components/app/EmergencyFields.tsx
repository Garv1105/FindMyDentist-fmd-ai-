import { Field, fieldCls } from "./Sheet";

type Props = { name: string; phone: string; onName: (v: string) => void; onPhone: (v: string) => void; who?: "your" | "their" };

/** Who to call when the patient can't be reached. Required: check it with emergencyProblem() in lib/fmd before saving. */
export function EmergencyFields({ name, phone, onName, onPhone, who = "your" }: Props) {
  return (
    <fieldset className="grid gap-3 rounded-xl border border-line p-4">
      <legend className="px-1 text-[13.5px] font-medium text-ink-2">Emergency contact (required)</legend>
      <p className="text-[13px] text-ink-3">The clinic calls this person only if {who} main number can&apos;t be reached.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Contact name">
          <input className={fieldCls} value={name} onChange={(e) => onName(e.target.value)} autoComplete="off" maxLength={200} required />
        </Field>
        <Field label="Alternate mobile number">
          <input className={fieldCls} value={phone} onChange={(e) => onPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="off" maxLength={20} placeholder="98765 43210" required />
        </Field>
      </div>
    </fieldset>
  );
}
