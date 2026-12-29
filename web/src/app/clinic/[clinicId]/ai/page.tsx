import { AiManager } from "@/components/clinic/ai/AiManager";
import { LiveAi } from "@/components/clinic/ai/LiveAi";
import { DEMO_MODE } from "@/toggle";

export const instant = false;

export default function AiManagerPage() {
  return DEMO_MODE ? <AiManager /> : <LiveAi />;
}
