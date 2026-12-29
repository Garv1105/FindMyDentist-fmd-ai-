import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";

/**
 * One-tap test logins for localhost against Keshav's local API (his seed_test_world accounts).
 * Off unless FMD_DEV_LOGINS=1, which only .env.local sets: on any real deployment this route is a 404.
 * Passwords come from .env.local (git-ignored), never from the code.
 */
const ACCOUNTS = [
  { key: "patient", name: "Ananya Kapoor", role: "Patient with visits, plans and bills", login: "+919000000350", to: "/records" },
  { key: "patient-new", name: "Karan Mehra", role: "New patient, no history", login: "+919000000351", to: "/dentists" },
  { key: "owner", name: "Dr. Rohan Malhotra", role: "Clinic owner, Smile Arc Dental Studio", login: "+919000000301", to: "/clinic" },
  { key: "associate", name: "Dr. Kavya Nair", role: "Associate dentist at two clinics", login: "+919000000302", to: "/clinic" },
  { key: "desk", name: "Ritu Yadav", role: "Front desk, Smile Arc Dental Studio", login: "+919000000340", to: "/clinic" },
  { key: "pending", name: "Dr. Pooja Agarwal", role: "Dentist, verification pending", login: "+919000000306", to: "/account/settings" },
  { key: "unverified", name: "Dr. Aditya Rao", role: "Dentist, not verified yet", login: "+919000000307", to: "/account/settings" },
  { key: "admin", name: "FMD Admin", role: "FMD's review team", login: "admin@example.com", to: "/admin" },
] as const;

const on = () => process.env.FMD_DEV_LOGINS === "1";

/** The list (no passwords), or ?code=admin: the newest admin email code from the local API's log. */
export async function GET(req: Request) {
  if (!on()) return new NextResponse(null, { status: 404 });
  if (new URL(req.url).searchParams.get("code") === "admin") {
    const log = await readFile(process.env.FMD_DEV_API_LOG ?? "", "utf8").catch(() => "");
    const code = [...log.matchAll(/DEV email to admin@example\.com[\s\S]*?verification code is (\d{6})/g)].at(-1)?.[1];
    return code ? NextResponse.json({ code }) : NextResponse.json({ error: "No admin code in the API log yet." }, { status: 404 });
  }
  return NextResponse.json(ACCOUNTS.map(({ key, name, role, to }) => ({ key, name, role, to })));
}

/** { key } → { login, password } for that test account. */
export async function POST(req: Request) {
  if (!on()) return new NextResponse(null, { status: 404 });
  const { key } = (await req.json().catch(() => ({}))) as { key?: string };
  const a = ACCOUNTS.find((x) => x.key === key);
  if (!a) return NextResponse.json({ error: "Unknown test account." }, { status: 404 });
  const password = key === "admin" ? process.env.FMD_DEV_ADMIN_PASSWORD : process.env.FMD_DEV_PASSWORD;
  if (!password) return NextResponse.json({ error: "Set the test passwords in web/.env.local." }, { status: 500 });
  return NextResponse.json({ login: a.login, password });
}
