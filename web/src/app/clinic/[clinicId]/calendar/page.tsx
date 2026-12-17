import { Calendar } from "@/components/clinic/calendar/Calendar";
import { LiveCalendar } from "@/components/clinic/calendar/live/LiveCalendar";
import { DEMO_MODE } from "@/toggle";

export const instant = false;

export default function CalendarPage() {
  return DEMO_MODE ? <Calendar /> : <LiveCalendar />;
}
