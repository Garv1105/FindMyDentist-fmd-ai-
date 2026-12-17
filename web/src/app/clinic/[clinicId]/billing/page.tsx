import { Billing } from "@/components/clinic/billing/Billing";
import { LiveBilling } from "@/components/clinic/billing/live/LiveBilling";
import { DEMO_MODE } from "@/toggle";

export const instant = false;

export default function BillingPage() {
  return DEMO_MODE ? <Billing /> : <LiveBilling />;
}
