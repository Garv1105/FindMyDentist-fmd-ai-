import { Source_Serif_4 } from "next/font/google";
import type { ReactNode } from "react";
import { ScholarShell } from "@/components/scholar/Shell";

// Scholar's reading face (answers, questions, slide titles)
const serif = Source_Serif_4({ variable: "--font-serif", subsets: ["latin"], preload: false });

/** FMD Scholar: its own app frame (study mode), sharing sign-in and membership with FMD Main. */
export default function ScholarLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${serif.variable} contents`}>
      <ScholarShell>{children}</ScholarShell>
    </div>
  );
}
