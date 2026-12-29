import { LiveTasks } from "@/components/clinic/tasks/LiveTasks";
import { Tasks } from "@/components/clinic/tasks/Tasks";
import { DEMO_MODE } from "@/toggle";

export const instant = false;

export default function TasksPage() {
  return DEMO_MODE ? <Tasks /> : <LiveTasks />;
}
