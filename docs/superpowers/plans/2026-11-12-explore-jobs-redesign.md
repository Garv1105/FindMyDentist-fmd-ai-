# FMD Main: Explore and Jobs Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild FMD Main's Explore as a full Instagram-pattern social feed and Jobs as a LinkedIn-style two-space careers board, on sample data, in a new premium "calm and bright" light look and a refined FMD dark look.

**Architecture:** Sample-data modules in `web/src/sample/` (async, API-shaped, persisted per viewer through `sample/store.ts`) hold all behaviour and carry the tests. React client components in `web/src/components/main/{explore,jobs,messages}/` render them. One `useViewer()` hook unifies the real account (`useMe`) and the demo account (`useDemoUser`), and every permission check runs through it. Theme tokens live in `globals.css` under the existing `data-theme` system.

**Tech Stack:** Next.js 16 App Router (Cache Components, Turbopack), React 19, Tailwind v4, `motion`, `lucide-react`, `next/image`, `node --test` with type stripping. `sharp` is already installed (used only by the media script).

**Spec:** `docs/superpowers/specs/2026-11-12-explore-jobs-redesign-design.md`

## Global Constraints

- Read `web/node_modules/next/dist/docs/` for any Next API before using it (`web/AGENTS.md`). This Next version differs from training data.
- No new runtime dependencies. No new UI framework.
- Sample data only: no backend calls added. Keep the proposed-API doc comment at the top of each sample module up to date.
- Light theme `white-royal`: page about `#f5f5f7`, cards `#ffffff`, text about `#1d1d1f`, a single accent royal blue about `#0a3fd1` (the `#1e4fd6` family). No pale-blue surface fills. Separation by space and soft shadow, not borders.
- Dark theme `obsidian-royal`: keep `#04050a` and `#0b0e18` surfaces and the `#5b8cff` accent; apply the same spacing and type rules.
- Font: Plus Jakarta Sans (already loaded as `--font-brand`).
- The navy top bar in light themes stays (`globals.css`, `:is(.top-bar, .nav-matte)` rule).
- Patients never create posts, reels or stories. Only verified dentists can apply to Dentist-space jobs.
- Media is local files under `web/public/media/`, served with `next/image`. Feed media is at least 1600 px on the long side; reels and stories are portrait. No hotlinking.
- Works at 360 px wide with no sideways scroll, with keyboard and screen reader, and with `prefers-reduced-motion`. Don't rely on `backdrop-filter`, because touch devices strip it.
- Copy: plain words, sentence case. A "Not medical advice. Book a consultation for anything clinical" note appears in patient-to-dentist chats.
- Commit per task on branch `feat/explore-jobs-redesign`. No AI attribution trailers (owner preference).

## Review Focus

1. **A signed-out visitor** browses Explore and Jobs and taps Like, Comment, Apply or Message. Expect a sign-in prompt that returns to the same place, never a crash or a silent no-op. *Test: Task 2 (`viewer` null permissions) and Task 15 (`apply(null, …)` throws "Sign in to apply").*
2. **A dentist who isn't verified yet** opens a Dentist-space job. They should see why they can't apply and a link to verification, not a disabled button with no reason. *Test: Task 15 `apply` rejects an unverified dentist with a "verified dentists only" message.*
3. **Applying twice to the same job**, or applying with an incomplete profile. Expect the same application to be returned (no duplicate) and a clear "finish your profile" message. *Test: Task 15.*
4. **Blocked or reset browser storage** (private mode). Everything still works for the tab, because `store.ts` falls back to memory. Seen stories, likes and messages reset on reload rather than throwing. *Test: Task 5 runs in node with no `localStorage`.*
5. **A creator who turned off messages from strangers** gets messaged by a patient they don't follow. Expect a clear "isn't accepting messages" state, with Book offered instead. *Test: Task 4 `openThread` throws `MessagesOff`.*

---

## Part 0: Foundation

### Task 1: Calm-and-bright tokens and refined dark

**Files:**
- Modify: `web/src/app/globals.css` (the `[data-theme="white-royal"]` block near line 226, and the light-theme overrides block from about line 1555, `--background` to `--button-secondary`)
- Modify: `web/src/lib/themes.ts` (the `white-royal` swatch)

**Interfaces:**
- Produces: new tokens available to every later task: `--shadow-card` (soft card shadow), `--shadow-lift` (hover), `--radius-card: 24px`, `--radius-media: 20px`, `--space-section: clamp(40px, 6vw, 88px)`, plus utility classes `.card` (surface, `--radius-card`, `--shadow-card`, no border) and `.type-display` (clamp 34–56 px, weight 700, letter-spacing −0.03em, line-height 1.05).

- [ ] **Step 1:** In the light-theme block set `--background: #f5f5f7; --background-secondary: #ececf0; --surface: #ffffff; --surface-elevated: #ffffff; --border: #e6e6eb; --border-strong: #d2d2d7; --text-primary: #1d1d1f; --text-secondary: #424245; --text-muted: #6e6e73; --text-faint: #6e6e73; --accent: #0a3fd1; --headline-accent: #0a3fd1; --accent-soft: rgba(10, 63, 209, 0.07); --shadow: rgba(0, 0, 0, 0.10)`. Keep every text colour at 4.5:1 or better on `#f5f5f7` and `#fff`.
- [ ] **Step 2:** Add `--shadow-card`, `--shadow-lift`, `--radius-card`, `--radius-media` and `--space-section` to `:root` (dark values) and to the light block (light: `--shadow-card: 0 1px 2px rgb(0 0 0 / .04), 0 12px 32px -16px rgb(0 0 0 / .12)`; dark: `0 1px 0 rgb(255 255 255 / .04) inset, 0 24px 48px -28px rgb(0 0 0 / .8)`). Add `.card` and `.type-display` in `@layer components`.
- [ ] **Step 3:** Verify: `npx tsc --noEmit` exits 0, `npm run lint` exits 0. Open `/explore` and `/jobs` in both themes. The pages show no pale-blue surface fills, and existing pages still read correctly.
- [ ] **Step 4:** Commit `style: calm-and-bright light tokens, card and display utilities`.

### Task 2: One viewer for every permission

**Files:**
- Create: `web/src/lib/viewer.ts` (pure, testable)
- Create: `web/src/lib/useViewer.ts` (hook)
- Test: `web/src/lib/viewer.test.ts`

**Interfaces:**
- Consumes: `Me` from `lib/fmd.ts`; `DemoUser` from `lib/demo.ts`; `useMe` from `lib/me.ts`; `useDemoUser` from `lib/useDemoUser.ts`.
- Produces:
  ```ts
  export type ViewerKind = "patient" | "dentist" | "clinic_owner" | "clinic_staff" | "student" | "company";
  export type Viewer = { id: string; name: string; initials: string; kind: ViewerKind; verifiedDentist: boolean; clinicId: string | null };
  export function fromMe(me: Me): Viewer;               // owner workspace → clinic_owner; receptionist → clinic_staff; dentist_profile → dentist; else patient
  export function fromDemo(u: DemoUser): Viewer;        // demo dentist and demo owner are verifiedDentist: true; clinic_front_desk → clinic_staff
  export const canCreate = (v: Viewer | null) => boolean;            // dentist(verified) | clinic_owner | student
  export const canPostJobs = (v: Viewer | null) => boolean;          // dentist(verified) | clinic_owner | company
  export const canManageApplicants = (v: Viewer | null) => boolean;  // canPostJobs || clinic_staff
  export const canApplyDentistRole = (v: Viewer | null) => boolean;  // v?.verifiedDentist === true
  export function useViewer(): Viewer | null | undefined;            // real account wins; else demo; undefined while loading
  ```

- [ ] **Step 1: Write the failing tests** (`viewer.test.ts`):
  - `test("demo roles map to viewers")`: `fromDemo` of each of the six `DEMO_USERS` gives kinds `patient, dentist, clinic_owner, clinic_staff, student, company`. The dentist and the owner have `verifiedDentist === true`; the others `false`.
  - `test("real accounts map by workspace and profile")`: a `Me` with workspace role `"owner"` gives `clinic_owner`; one with `"receptionist"` gives `clinic_staff`; one with `dentist_profile.verification_status "pending"` gives `dentist` with `verifiedDentist false`; a bare `Me` gives `patient`.
  - `test("permissions")`: `canCreate(null) === false`; a patient can't create; a student can create; `canPostJobs` is true for the company and false for the student; `canManageApplicants` is true for clinic_staff; `canApplyDentistRole` is false for an unverified dentist.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL, because `viewer.ts` doesn't exist.
- [ ] **Step 3:** Implement `viewer.ts` and `useViewer.ts`. `useViewer`: if `useMe()` is a `Me`, use `fromMe`; else if the demo user exists, use `fromDemo`; return `undefined` while either is still loading.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: one viewer for real and demo accounts, with permission checks`.

### Task 3: Media library

**Files:**
- Create: `web/scripts/fetch-media.mjs`
- Create: `web/src/sample/media.ts`
- Create: `web/public/media/{feed,reels,stories,avatars,clinics}/*` (downloaded)
- Test: `web/src/sample/media.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type MediaKind = "photo" | "video";
  export type Media = { key: string; kind: MediaKind; src: string; w: number; h: number; alt: string; poster?: string; credit: string };
  export const MEDIA: Record<string, Media>;
  export const media = (key: string) => Media; // throws on an unknown key
  ```

- [ ] **Step 1:** Find free-licence photos and short clips on Unsplash and Pexels (use web search). You need about 40 photos: dental clinics, dentists at work, smiles, aligners, implants models, kids at the dentist, students in labs, clinic interiors and exteriors, headshots for avatars. You also need about 6 portrait clips of 5–15 s. Record each source URL and credit. Avoid recognisable real patients' clinical close-ups that imply real cases. Prefer staged or stock.
- [ ] **Step 2:** Write `fetch-media.mjs` (a list of `{ key, url, folder, alt, credit }`). It downloads each file, uses `sharp` to resize and convert photos to WebP (long side 2000 for feed and clinics, 1080×1920 for stories, 400×400 for avatars, quality 82), and writes `src/sample/media.ts` with the real `w` and `h`. Videos are saved as given (MP4, under 4 MB each) with a WebP poster from the first frame, or a supplied poster photo.
- [ ] **Step 3: Write the failing test** `test("every media file exists at full resolution")`: for each `MEDIA` entry, `fs.existsSync("public" + src)`. Feed and clinic photos have `Math.max(w, h) >= 1600`. Story and reel entries have `h > w`. Every entry has a non-empty `alt` and `credit`.
- [ ] **Step 4:** Run `node scripts/fetch-media.mjs`, then `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: local full-resolution media library for Explore and Jobs` (include the files).

### Task 4: Shared inbox data

**Files:**
- Create: `web/src/sample/messages.ts`
- Test: `web/src/sample/messages.test.ts`

**Interfaces:**
- Consumes: `read` and `write` from `sample/store.ts`; `Viewer` from Task 2.
- Produces:
  ```ts
  export type Party = { id: string; name: string; avatar: string | null; kind: "patient" | "dentist" | "clinic" | "student" | "company"; verified: boolean };
  export type Attachment = { type: "post"; postId: string } | { type: "story"; storyId: string } | { type: "job"; jobId: string };
  export type Message = { id: string; from: string; body: string; attachment?: Attachment; at: string; reaction?: string };
  export type Thread = { id: string; with: Party; context: "direct" | "job"; jobId?: string; messages: Message[]; unread: number; clinicalNote: boolean };
  export class MessagesOff extends Error {}
  export async function inbox(viewerId: string): Promise<Thread[]>;  // newest first; seeded with 4 demo threads
  export async function openThread(viewer: Viewer, withParty: Party, ctx?: { jobId?: string }): Promise<Thread>; // reuses an existing thread for the same party and job
  export async function sendMessage(viewerId: string, threadId: string, body: string, attachment?: Attachment): Promise<Message>; // trims; rejects empty body without attachment; max 2000 chars
  export async function markRead(viewerId: string, threadId: string): Promise<void>;
  export async function setAcceptsStrangers(partyId: string, on: boolean): Promise<void>;
  export const unreadCount = (threads: Thread[]) => number;
  ```

- [ ] **Step 1: Write the failing tests:**
  - `test("opening the same chat twice reuses it")`: `openThread(v, dr)` twice gives the same `id`; with `{ jobId: "j1" }` it's a different thread, with `context: "job"`.
  - `test("patient to dentist chats carry the clinical note")`: patient viewer and dentist party give `clinicalNote: true`; dentist to dentist gives `false`.
  - `test("messages off for strangers")`: after `setAcceptsStrangers(dr.id, false)`, a patient who doesn't follow them gets a rejection from `openThread` with `MessagesOff`.
  - `test("sending and unread")`: `sendMessage` with `"  hi  "` stores `"hi"`; an empty body with no attachment throws; `inbox` is sorted by the last message, newest first; `markRead` sets `unread` to 0.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. The follow check for `MessagesOff` uses `following(viewerId)` from `sample/content.ts`. Keys: `fmd-demo:messages:<viewerId>` and `fmd-demo:accepts:<partyId>`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: shared inbox sample data for Explore and Jobs`.

### Task 5: Messages UI

**Files:**
- Create: `web/src/components/main/messages/Inbox.tsx`, `Chat.tsx`
- Create: `web/src/app/(main)/messages/page.tsx`, `web/src/app/(main)/messages/[threadId]/page.tsx`
- Modify: `web/src/components/main/MainShell.tsx` (add a Messages icon with an unread dot to the top bar)

**Interfaces:**
- Consumes: Task 4's functions; `useViewer` (Task 2).
- Produces: `<Chat threadId />`, and the route `/messages/[threadId]` that later tasks link to after `openThread`.

- [ ] **Step 1:** Build `Inbox`: search, a list with avatar, name, verified tick, last line, time and unread badge. Job threads show the job title as a subtitle. Empty and signed-out states (sign in, then return).
- [ ] **Step 2:** Build `Chat`: header (party, View profile), bubbles grouped by sender with time separators over 1 hour, attachment cards (post thumbnail, story thumbnail, job card), and the clinical note banner with a Book link when `clinicalNote`. The composer has Enter to send and Shift+Enter for a newline. On desktop, list and chat sit side by side at `lg`; on phones, one at a time.
- [ ] **Step 3:** Verify `npx tsc --noEmit` and `npm run lint` are clean. Then check by hand: sign in as the demo patient, open `/messages`, send a message, reload, and the message is still there.
- [ ] **Step 4:** Commit `feat: messages inbox and chat`.

## Part A: Explore

### Task 6: Content model: creators, media posts, carousels, slides

**Files:**
- Create: `web/src/sample/creators.ts`
- Modify: `web/src/sample/content.ts` (types, seed posts, `feed`, `Tab`), `web/src/sample/content.test.ts`
- Modify: callers broken by the type change: `components/main/explore/Explore.tsx`, `Create.tsx`, `app/(main)/saved` and `sample/saved.ts` if they read `media` or `kind`

**Interfaces:**
- Consumes: `media()` (Task 3).
- Produces:
  ```ts
  // creators.ts
  export type CreatorKind = "dentist" | "clinic" | "student" | "fmd";
  export type Creator = { id: string; handle: string; name: string; kind: CreatorKind; specialty: string; city: string; verified: boolean; avatar: string; bio: string; followers: number; following: number; bookable: boolean; clinicId: string | null; highlights: { id: string; title: string; cover: string; storyIds: string[] }[] };
  export const CREATORS: Creator[];                    // 10–14 creators: about 7 dentists, 3 clinics (one is smile-studio), 2 students, FMD
  export const creatorById: (id: string) => Creator | undefined;
  export const creatorByHandle: (handle: string) => Creator | undefined;
  // content.ts
  export type Kind = "photo" | "carousel" | "video" | "slides" | "poll";
  export type Tab = "for_you" | "following" | "reels";
  // Post: author: Author (adds handle, avatar, city, kind: CreatorKind); media: Media[] (was a single object; slides = 2–6 text-on-image slides as Media with alt as slide text); caption replaces title+body (keep `title` as the first line for slides and articles); tags: string[]; treatment?: { name: string; duration?: string }; is_case keeps the consent rule
  ```

- [ ] **Step 1: Update the tests first** (`content.test.ts`): keep the sponsored, consent, personalisation and poll tests, with `"learn"` removed. Add:
  - `test("every post has full-resolution media except polls")`: every non-poll post has `media.length >= 1`; carousels have 2–10 items; `reels` returns only `video` posts.
  - `test("case posts carry a treatment chip and a consent line")`: `is_case` posts have `treatment` set and the caption contains "consent".
  - `test("only creators author posts")`: every post's `author.kind` is in `["dentist", "clinic", "student", "fmd"]`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Rewrite the seed into about 30 posts across creators, using media keys. Old article posts become `slides`. Keep `p-gums-poll`, `p-sponsored` (now a photo post) and the case post IDs so the saved and poll tests still hold. Fix broken callers to compile (a simple render is fine; the next tasks redesign them).
- [ ] **Step 4:** Run `npm test`, `npx tsc --noEmit` and `npm run lint`. Expected: all pass.
- [ ] **Step 5:** Commit `feat: Explore creators and media posts (photos, carousels, slides, reels)`.

### Task 7: Stories

**Files:**
- Create: `web/src/sample/stories.ts`, `web/src/sample/stories.test.ts`
- Create: `web/src/components/main/explore/StoryRail.tsx`, `StoryViewer.tsx`

**Interfaces:**
- Consumes: `CREATORS` and `media()`; `openThread` and `sendMessage` (Task 4); `canCreate` (Task 2).
- Produces:
  ```ts
  export type StoryItem = { id: string; media: Media; at: string; caption?: string; link?: { label: string; href: string } };
  export type StoryRing = { creator: Creator; items: StoryItem[]; seen: boolean };
  export async function storyRail(viewerId: string | null, now?: number): Promise<StoryRing[]>; // only items under 24 h old; unseen first, then seen; followed creators first within each group
  export async function markStorySeen(viewerId: string, storyId: string): Promise<void>;
  export async function addStory(viewerId: string, creatorId: string, mediaKey: string, caption?: string): Promise<StoryItem>;
  ```

- [ ] **Step 1: Write the failing tests:** items older than 24 h are excluded; a ring is `seen` only when all its items are seen; unseen rings come before seen ones; a signed-out rail works and nothing is seen.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the data. Then build `StoryRail`: a horizontal scroll of rings (gradient ring when unseen, grey when seen) and "Your story" with a plus for `canCreate`. Build `StoryViewer`: full-screen dialog with segmented progress bars (5 s per photo, video length per clip), tap right or left for next or back, press and hold to pause, swipe left for the next creator, swipe down or Esc to close, a reply box that sends with an `{ type: "story" }` attachment, and focus trapped. Under reduced motion, no auto-advance: show tap arrows.
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Check by hand on a 360 px viewport.
- [ ] **Step 5:** Commit `feat: Explore stories rail and viewer`.

### Task 8: Feed and post card

**Files:**
- Rewrite: `web/src/components/main/explore/Explore.tsx` (the page shell and feed)
- Create: `web/src/components/main/explore/PostCard.tsx`, `Carousel.tsx`, `ShareSheet.tsx`, `ExploreNav.tsx`
- Modify: `web/src/app/globals.css` (heart-pop keyframes, reduced-motion off)

**Interfaces:**
- Consumes: `feed`, `toggleLike`, `toggleFollow` and `report` (content.ts); saves (`sample/saved.ts`); `openThread` and `sendMessage`; `StoryRail`; `useViewer` and `canCreate`; `creatorById`.
- Produces: `<PostCard p: FeedItem viewer: Viewer | null onChange />` (reused by the profile, post page and search); `<ExploreNav active: "home" | "search" | "create" | "reels" | "profile" />`.

- [ ] **Step 1:** `ExploreNav`: a bottom tab bar on phones (Home, Search, Create only if `canCreate`, Reels, Profile), and a slim left rail at `lg` with labels. Active state: filled icon plus ink colour.
- [ ] **Step 2:** `PostCard`:
  - Header: avatar with a story ring if they have an unseen story, name and verified tick, specialty and city, Follow if not following, and an overflow menu (Report, Copy link, Unfollow, Why you're seeing this showing `reason`).
  - Media: `next/image` with `sizes="(min-width:1024px) 620px, 100vw"`, rounded `--radius-media`. Carousels swipe with scroll-snap and show dots and a count; video autoplays muted while in view and pauses when out. Double-tap likes with a heart pop (it never unlikes).
  - Action row: like, comment, share (`ShareSheet` copies a link or sends to a chat), save.
  - Caption with "more", tags and the time posted. A case chip shows `treatment.name · duration`. Consent line on cases. "Book Dr. X" if `author.bookable`, linking to `/book/[dentistId]`. "Ask FMD AI" links to `/assistant?about=post:<id>`. Sponsored label.
  - Signed-out actions send to `/login?next=<here>`.
- [ ] **Step 3:** `Explore.tsx`: the stories rail, then For you and Following tabs, then a single column of cards at max 620 px centred. On desktop a right column shows suggested creators (5, with Follow) and small links. Skeletons sized like real cards.
- [ ] **Step 4:** Verify tsc and lint are clean and `npm test` passes. Check by hand in both themes at 360 px and 1440 px.
- [ ] **Step 5:** Commit `feat: Explore feed with stories, carousels, double-tap like, share and save`.

### Task 9: Comments sheet

**Files:**
- Modify: `web/src/sample/content.ts` (the `Comment` type and functions), `content.test.ts`
- Create: `web/src/components/main/explore/Comments.tsx`
- Modify: `PostCard.tsx` (open the sheet), `app/(main)/explore/[postId]/page.tsx` (post page uses `PostCard` plus inline comments)

**Interfaces:**
- Produces: `Comment` gains `parent_id: string | null; likes: number; liked: boolean; author_id: string | null`. `addComment(userId, name, postId, body, parentId?: string)`. `toggleCommentLike(userId, commentId)`. `comments()` returns top-level comments oldest first, each with `replies: Comment[]`.

- [ ] **Step 1: Write the failing tests:** a reply nests under its parent; a reply to a reply attaches to the top-level parent; `toggleCommentLike` toggles; an empty or whitespace body throws.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL. **Step 3:** Implement the data and the sheet: a bottom sheet on phones and a side panel on desktop, with Reply (shows "Replying to …") and a heart per comment. **Step 4:** `npm test` passes. **Step 5:** Commit `feat: Explore comments with replies and likes`.

### Task 10: Reels

**Files:**
- Create: `web/src/components/main/explore/Reels.tsx`, `web/src/app/(main)/explore/reels/page.tsx`

**Interfaces:**
- Consumes: `feed(userId, "reels")`, `toggleLike`, `Comments`, `ShareSheet`, `media()`.

- [ ] **Step 1:** Full-height vertical scroll-snap player (`100dvh` minus nav). Exactly one video plays at a time (IntersectionObserver at 0.6), with tap to pause, a sound toggle remembered for the visit, a progress bar and a poster until ready. The right rail has like and count, comments, share, save and Ask FMD AI. Bottom: creator, Follow, caption with "more", and Book when bookable. Keyboard: up and down arrows move between reels; space pauses.
- [ ] **Step 2:** Under reduced motion there's no autoplay; show a play button.
- [ ] **Step 3:** Verify tsc and lint, then check by hand: swiping, audio and the single active video.
- [ ] **Step 4:** Commit `feat: Explore reels player`.

### Task 11: Search and discovery grid

**Files:**
- Modify: `web/src/sample/content.ts` (add `searchExplore`), `content.test.ts`
- Create: `web/src/components/main/explore/Discover.tsx`, `web/src/app/(main)/explore/search/page.tsx`

**Interfaces:**
- Produces: `searchExplore(q: string): Promise<{ creators: Creator[]; posts: FeedItem[]; tags: { tag: string; count: number }[] }>`. Case-insensitive across name, handle, specialty, city, caption and tags; a leading `#` searches tags only.
- Produces: `discoverGrid(userId, topic?: string): Promise<FeedItem[]>` (a mix where every 5th tile is a reel).

- [ ] **Step 1: Failing tests:** `searchExplore("ortho")` finds the orthodontist creators; `"#aligners"` returns only tagged posts and the tag with its count; `""` returns empty lists.
- [ ] **Step 2:** Run tests, then implement. In the UI the search field has Accounts, Posts and Tags results. With no query, show topic chips (For you, Aligners, Implants, Whitening, Kids, Gum health, Students) over a 3-column grid with tall reel tiles (`grid-auto-flow: dense`). Hover on desktop shows likes and comments. **Step 3:** Tests pass. **Step 4:** Commit `feat: Explore search and discovery grid`.

### Task 12: Profiles

**Files:**
- Create: `web/src/components/main/explore/Profile.tsx`, `web/src/app/(main)/explore/u/[handle]/page.tsx`
- Modify: `content.ts` (add `creatorPosts`), `content.test.ts`

**Interfaces:**
- Produces: `creatorPosts(userId, creatorId, tab: "posts" | "reels" | "tagged"): Promise<FeedItem[]>`.
- Every creator name or avatar in Tasks 7–11 links to `/explore/u/<handle>`. The viewer's own profile is reached from `ExploreNav` Profile: creators see their profile; everyone else sees their own Saved grid plus following.

- [ ] **Step 1: Failing test:** the posts tab excludes videos, the reels tab is only videos, and tagged posts are ones whose tags include the handle.
- [ ] **Step 2:** Implement. Header: large avatar with a story ring opening the viewer, name and tick, specialty and city, bio, counts (posts, followers, following), and buttons Follow or Following, Message (`openThread`, then `/messages/<id>`; `MessagesOff` shows a "Book instead" toast), and Book for `bookable`. Then the highlights row and a 3-across square grid with Posts, Reels and Tagged tabs (Saved on your own). Clinics show the clinic address line and a link to `/clinics/[clinicId]`.
- [ ] **Step 3:** Tests pass, tsc and lint clean. **Step 4:** Commit `feat: Explore profiles`.

### Task 13: Create a post, reel or story

**Files:**
- Modify: `web/src/components/main/explore/Create.tsx`, `content.ts` (the `Draft` type: `kind: Kind`, `media: string[]` media keys, `caption`, `tags`, `treatment?`), `content.test.ts`

**Interfaces:**
- Consumes: `canCreate`; `addStory` (Task 7); the existing `checkDraft`, `saveDraft` and `DEID_CHECKS` review flow (keep it: cases need consent and the de-identification checks).

- [ ] **Step 1: Failing tests:** `checkDraft` of a carousel with 1 media item gives the error "Add at least 2 photos"; a case without consent ticks gives the existing consent error; a reel requires a video key.
- [ ] **Step 2:** Implement. Step 1 of the flow picks Post, Reel or Story. Step 2 chooses media from the sample library (a picker grid standing in for upload). Step 3 sets caption, tags, an optional treatment chip and a case toggle with the consent and de-identification checklist. Step 4 previews with `PostCard`, then shares. Stories publish immediately through `addStory`; posts and reels go to review (the existing `REVIEW_MS`). `/explore/new` redirects patients to `/explore` with a toast.
- [ ] **Step 3:** Tests pass. **Step 4:** Commit `feat: create posts, reels and stories`.

## Part B: Jobs

### Task 14: Jobs model: spaces and employers

**Files:**
- Modify: `web/src/sample/jobs.ts`, `web/src/sample/jobs.test.ts`; remove `canPostJobs` from `jobs.ts` (Task 2's `canPostJobs` replaces it; update its callers in `Jobs.tsx`)

**Interfaces:**
- Produces:
  ```ts
  export type Space = "dentist" | "team";
  export const DENTIST_ROLES = { associate: "Associate dentist", specialist: "Consultant / specialist (MDS)", locum: "Locum dentist", educator: "Clinical educator" } as const;
  export const TEAM_ROLES = { intern: "Internship", assistant: "Dental assistant", hygienist: "Dental hygienist", front_desk: "Front desk / coordinator", manager: "Clinic manager", other: "Other" } as const;
  export type Role = keyof typeof DENTIST_ROLES | keyof typeof TEAM_ROLES;
  export const spaceOf = (role: Role): Space;
  export type Employer = { id: string; kind: "clinic" | "dentist" | "company"; name: string; verified: boolean; clinic_id: string | null; logo: string; photos: string[]; about: string; city: string; size?: string };
  // Job: drops `apply`; adds space: Space; employer: Employer; day_to_day: string[]; benefits: string[]; specialization?: string (dentist space); qualification: "BDS" | "MDS" | "Diploma" | "Any"
  export type JobFilters = { space: Space; q?: string; role?: string; city?: string; type?: string; experience?: string; salary_min?: number };
  export async function searchJobs(userId: string | null, f: JobFilters, now?: number): Promise<Job[]>; // only that space's jobs
  export async function spaceCounts(now?: number): Promise<Record<Space, number>>;
  ```

- [ ] **Step 1: Update the tests:** keep the expiry, closed and renew tests. Add `test("spaces never mix")`: `searchJobs({ space: "dentist" })` contains only `DENTIST_ROLES` roles and `"team"` only `TEAM_ROLES`. Add `test("companies can post in either space")`: `postJob("demo-company", { …input, role: "educator" }, null)` returns `space: "dentist"`, and with `role: "other"` returns `space: "team"`. Add `test("employer details")`: every seeded job has an employer with at least 3 photos (clinics and companies) and a logo.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Reseed about 18 jobs (about 9 per space) across 8 employers: premium clinics in Mumbai, Bengaluru, Delhi NCR, Hyderabad and Chennai, a neighbourhood clinic, one dentist-run practice and one aligner company, all using media keys. Space comes from role. `postJob(userId, input, editId, now)` takes `input.role` and validates against the space.
- [ ] **Step 4:** Tests pass. **Step 5:** Commit `feat: jobs in two spaces with rich employers`.

### Task 15: Applicant profile and applications

**Files:**
- Create: `web/src/sample/applications.ts`, `web/src/sample/applications.test.ts`

**Interfaces:**
- Consumes: `Viewer` and `canApplyDentistRole`; `getJob`; `openThread` (Task 4).
- Produces:
  ```ts
  export type Experience = { title: string; place: string; from: string; to: string | null };
  export type ApplicantProfile = { userId: string; name: string; phone: string; email: string; city: string; headline: string; qualifications: string[]; experience: Experience[]; skills: string[]; languages: string[]; cv: { name: string; size: number } | null;
    dentist?: { council: string; registration_no: string; degree: "BDS" | "MDS"; specialization?: string; years: number } };
  export const profileGaps = (p: ApplicantProfile | null, space: Space) => string[]; // human labels of missing required fields; dentist space also needs `dentist`
  export async function getProfile(userId: string): Promise<ApplicantProfile | null>;
  export async function saveProfile(p: ApplicantProfile): Promise<ApplicantProfile>;
  export type AppStatus = "sent" | "seen" | "shortlisted" | "declined";
  export type Application = { id: string; jobId: string; userId: string; note: string; status: AppStatus; at: string; updated_at: string; snapshot: ApplicantProfile };
  export async function apply(viewer: Viewer | null, jobId: string, note: string): Promise<Application>; // idempotent per (user, job)
  export async function myApplications(userId: string): Promise<(Application & { job: Job })[]>;
  export async function applicantsFor(viewer: Viewer, jobId: string): Promise<Application[]>; // only canManageApplicants for that employer
  export async function setStatus(viewer: Viewer, applicationId: string, status: Exclude<AppStatus, "sent">): Promise<Application>;
  ```

- [ ] **Step 1: Write the failing tests** (exact messages):
  - `apply(null, id, "")` rejects with `"Sign in to apply"`.
  - An unverified dentist applying to a dentist-space job rejects with `"Only verified dentists can apply to dentist roles"`.
  - An incomplete profile rejects with `"Finish your profile first: " + gaps.join(", ")`.
  - Applying twice returns the same `id`.
  - `setStatus` by a viewer from another clinic rejects with `"Not your job"`.
  - The first `applicantsFor` call by the employer moves `sent` to `seen`.
  - `profileGaps(null, "team")` includes `"Name"`.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Seed 3–5 demo applicants on the jobs owned by `smile-studio` so the poster side has data.
- [ ] **Step 4:** Tests pass. **Step 5:** Commit `feat: reusable applicant profile and in-app applications`.

### Task 16: Jobs board (two spaces)

**Files:**
- Rewrite: `JobsPage` in `web/src/components/main/jobs/Jobs.tsx` and move it to `web/src/components/main/jobs/Board.tsx`, with `JobCard.tsx`
- Modify: `web/src/app/(main)/jobs/page.tsx` (landing); create `web/src/app/(main)/jobs/dentists/page.tsx` and `web/src/app/(main)/jobs/team/page.tsx`

**Interfaces:**
- Consumes: `searchJobs`, `spaceCounts`, `DENTIST_ROLES` and `TEAM_ROLES`, `media()`.

- [ ] **Step 1:** `/jobs` landing: a `type-display` headline and two large entry panels side by side (stacked on phones). **Dentist roles** is a dark, editorial panel with clinic photography and the line "For verified dentists"; **Clinic team** is a bright panel. Each shows its live count. Below that, "Featured employers" shows logos and photos.
- [ ] **Step 2:** Each space page has a quiet sticky search with filters (role chips from that space's roles, then city, type, experience and pay as compact selects) and calm cards in 1, 2 or 3 columns: employer photo strip, logo, verified badge, title, location, pay, type, posted time and a save heart. The dentist space shows qualification and specialisation on the card and a "Verified dentists only" note in its header.
- [ ] **Step 3:** Verify tsc and lint, then check by hand in both themes and at 360 px. **Step 4:** Commit `feat: jobs board in two separate spaces`.

### Task 17: Job page, applying, profile editor

**Files:**
- Rewrite: `JobPage` and move it to `web/src/components/main/jobs/JobPage.tsx`; create `ApplySheet.tsx`
- Create: `web/src/components/main/jobs/ProfileEditor.tsx`, `web/src/app/(main)/account/career/page.tsx`, `web/src/app/(main)/jobs/applications/page.tsx`

**Interfaces:**
- Consumes: Task 15 (all), `openThread`, `canApplyDentistRole`, `useViewer`.

- [ ] **Step 1:** Job page: an employer photo gallery hero (Airbnb-style, 1 large plus 4 small, opening a lightbox), the title, employer, verified badge, location and pay. Then about the role, day to day, requirements, benefits, about the employer and the map line. A sticky action card has Apply and Message (`openThread` with the job, then `/messages/<id>`) and, for the dentist space without verification, a reason and a link to `/account/dentist`. Keep the existing report-job flow and the "never pay to apply" note.
- [ ] **Step 2:** `ApplySheet`: shows the profile snapshot and gaps (with an "Edit profile" deep link that returns to the job) and an optional note (max 1000), then Send application. Success shows the status and a link to `/jobs/applications`.
- [ ] **Step 3:** `ProfileEditor` at `/account/career`: the sections from `ApplicantProfile`. The dentist section appears for dentist viewers, prefilled from `me.dentist_profile` if present. The CV takes a file name and size only (sample data). `/jobs/applications` lists your applications with status pills (Sent, Seen, Shortlisted, Not this time).
- [ ] **Step 4:** Verify tsc and lint, then walk the flows by hand: demo dentist applies to a dentist job; demo student is blocked there and applies to a team job.
- [ ] **Step 5:** Commit `feat: job page, apply in FMD, career profile and my applications`.

### Task 18: Poster side

**Files:**
- Rewrite: `NewJobPage` and `MyJobsPage` and move them to `web/src/components/main/jobs/Post.tsx` and `Mine.tsx`
- Create: `web/src/components/main/jobs/Applicants.tsx`, `web/src/app/(main)/jobs/mine/[id]/page.tsx`

**Interfaces:**
- Consumes: `canPostJobs` and `canManageApplicants`; `postJob`, `myJobs`, `renewJob` and `closeJob`; `applicantsFor` and `setStatus`; `openThread`.

- [ ] **Step 1:** Post a job: pick the space first (two big choices; companies see both; clinics and dentists see both too), then fields for that space (dentist adds qualification and specialisation), then a preview using `JobCard` and post. Front-desk staff can't open this page; they see a notice.
- [ ] **Step 2:** My jobs: cards with status, days left, applicant count and new badge, plus renew and close. The applicants page lists applicants with a profile snapshot drawer, Shortlist, Decline and Message actions, and filter by status.
- [ ] **Step 3:** Verify tsc and lint, then by hand: demo owner posts a dentist job, demo dentist applies, the owner sees it as Seen and shortlists, and the dentist's `/jobs/applications` shows Shortlisted.
- [ ] **Step 4:** Commit `feat: post jobs and manage applicants`.

### Task 19: Polish and final check

**Files:** any touched above.

- [ ] **Step 1:** Run `npm test`, `npx tsc --noEmit`, `npm run lint` and `npm run build`. Expected: all pass with 0 failures.
- [ ] **Step 2:** Walk every new route in light and dark at 360, 768 and 1440 px: `/explore`, `/explore/reels`, `/explore/search`, `/explore/u/<handle>`, `/explore/new`, `/messages`, `/jobs`, `/jobs/dentists`, `/jobs/team`, `/jobs/<id>`, `/jobs/applications`, `/jobs/mine`, `/jobs/mine/<id>`, `/account/career`. Check for no sideways scroll, focus rings visible, the reduced-motion toggle respected, no blurry media and no pale-blue fills.
- [ ] **Step 3:** Update `README.md` (FMD Main section: Explore, Messages and Jobs routes and what's demo-only).
- [ ] **Step 4:** Commit `docs: Explore, Messages and Jobs in the README`.
