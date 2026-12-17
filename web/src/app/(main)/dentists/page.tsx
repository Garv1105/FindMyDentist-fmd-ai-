import type { Metadata } from "next";
import { Suspense } from "react";
import { parseFilters } from "@/lib/dentistFilters";
import { searchProviders } from "@/sample/providers";
import { DEMO_MODE } from "@/toggle";
import { DentistSearch } from "@/components/main/dentists/Search";
import { DentistSearchSkeleton } from "@/components/main/Skeletons";

// demo directory for now: kept out of search engines until real profiles are listed
export const metadata: Metadata = { title: "Find a dentist · FMD", robots: { index: false, follow: false } };

type Params = Promise<Record<string, string | string[] | undefined>>;

async function First({ searchParams }: { searchParams: Params }) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) for (const x of [v ?? []].flat()) q.append(k, x);
  if (!DEMO_MODE) return <DentistSearch first={null} />; // the backend counts searches per visitor, so the browser asks it
  const r = await searchProviders({ ...parseFilters(q), page: 1 });
  return <DentistSearch first={{ key: q.toString(), r, items: r.items }} />;
}

export default function Page({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<DentistSearchSkeleton />}>
      <First searchParams={searchParams} />
    </Suspense>
  );
}
