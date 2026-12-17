import { Building2, GraduationCap, Hospital, Stethoscope, UserRound, type LucideIcon } from "lucide-react";
import type { AccountType } from "@/sample/onboarding";

/** one icon per account type, on sign-up and in onboarding */
export const ICONS: Record<AccountType, LucideIcon> = { patient: UserRound, dentist: Stethoscope, clinic: Hospital, student: GraduationCap, company: Building2 };
