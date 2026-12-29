/**
 * What to expect before booking, shown under the questions on Find a dentist once a treatment or problem is searched.
 * General information only: no diagnosis, no prices, no promises.
 *
 * NOT YET CHECKED BY A DENTIST. Until one has read every line, it shows on our own computers only: set REVIEWED to true
 * (and write who checked it, and when) to show it to patients.
 */
const REVIEWED = false;
export const SHOW_GUIDES = REVIEWED || process.env.NODE_ENV !== "production";

export type Guide = { title: string; what: string; visits: string; who: string; ask: [string, string, string] };

const GUIDES: [RegExp, Guide][] = [
  [
    /root ?canal|\brct\b|tooth ?ache|tooth pain|pain in (my )?tooth/i,
    {
      title: "Tooth pain and root canals",
      what: "Tooth pain has many causes, so the first visit is an examination, often with an X-ray. A root canal is one possible treatment: it cleans out the inside of a tooth so the tooth can stay.",
      visits: "Often 1 to 3",
      who: "General dentist or endodontist",
      ask: ["What is causing the pain?", "Will the tooth need a crown afterwards?", "What is the full cost, with X-rays?"],
    },
  ],
  [
    /brace|aligner|crooked|orthodon/i,
    {
      title: "Braces and aligners",
      what: "Both move teeth slowly into place. The first visit usually includes photos, X-rays and a scan or mould, and then a plan.",
      visits: "Regular check-ups over many months",
      who: "Orthodontist",
      ask: ["How long will it take for me?", "Would braces or aligners suit me better?", "Are retainers included in the cost?"],
    },
  ],
  [
    /missing|implant|bridge|denture/i,
    {
      title: "Replacing a missing tooth",
      what: "The usual choices are an implant, a bridge or a denture. Which ones suit you depends on your gums, bone and the teeth next to the gap.",
      visits: "Several, depending on the choice",
      who: "Prosthodontist, or a dentist who places implants",
      ask: ["Which choices would work for me?", "How long does each one usually last?", "What is the total cost, start to finish?"],
    },
  ],
  [
    /gum|bleed|periodon/i,
    {
      title: "Gum problems",
      what: "Bleeding or sore gums are common and worth having checked. Treatment often starts with a professional cleaning.",
      visits: "Depends on how the gums are",
      who: "General dentist or periodontist",
      ask: ["How healthy are my gums?", "Do I need a deeper cleaning?", "How often should I come back?"],
    },
  ],
  [
    /clean|scaling|polish|check-?up|consult/i,
    {
      title: "Check-ups and cleaning",
      what: "The dentist looks at your teeth and gums and tells you if anything needs attention. A cleaning removes hardened build-up that brushing can't.",
      visits: "Usually 1",
      who: "General dentist",
      ask: ["Is there anything to keep an eye on?", "Is cleaning included in the fee?", "When should I come next?"],
    },
  ],
  [
    /child|kid|paediatric|pediatric|milk t(oo|ee)th/i,
    {
      title: "Taking a child to the dentist",
      what: "A first visit is mostly about getting to know the dentist: a look at the teeth, and advice on brushing and food.",
      visits: "Usually 1, then regular check-ups",
      who: "Paediatric dentist or general dentist",
      ask: ["Are the teeth coming in as expected?", "How should we brush at this age?", "How do you help a nervous child?"],
    },
  ],
];

export const guideFor = (search: string | undefined): Guide | null => (search ? (GUIDES.find(([re]) => re.test(search))?.[1] ?? null) : null);
