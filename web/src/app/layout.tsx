import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Plus_Jakarta_Sans } from "next/font/google";
import CursorFx from "@/components/CursorFx";
import { PageTransition } from "@/components/PageTransition";
import SlowCheck from "@/components/SlowCheck";
import ServiceWorker from "@/components/ServiceWorker";
import { SITE } from "@/lib/site";
import { noFlashScript } from "@/lib/themes";
import { LIVE_HOSTS } from "@/toggle";
import "./globals.css";

// brand face: Plus Jakarta Sans, variable (200–800), self-hosted by next/font
const brandSans = Plus_Jakarta_Sans({ variable: "--font-brand", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], preload: false });
// reading face for dense, everyday text (notifications, chats): Inter with optical sizing, the closest open match to SF Pro
const readSans = Inter({ variable: "--font-read", subsets: ["latin"], axes: ["opsz"], preload: false });

// what search engines and social networks show for the site; the share image is app/opengraph-image.png, the icons
// app/icon.png, app/apple-icon.png and app/favicon.ico (all picked up by file name)
export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} - Find Verified Dentists Near You & AI Dental Guidance`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  keywords: SITE.keywords,
  applicationName: SITE.name,
  authors: [{ name: SITE.name, url: SITE.url }],
  creator: SITE.name,
  publisher: SITE.name,
  category: "health",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/",
    siteName: SITE.name,
    title: `${SITE.name} - ${SITE.tagline}`,
    description: SITE.description,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} - ${SITE.tagline}`,
    description: SITE.description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  verification: {
    ...(SITE.verification.google && { google: SITE.verification.google }),
    ...(SITE.verification.bing && { other: { "msvalidate.01": SITE.verification.bing } }),
  },
};

// structured data: who the site is (name, logo, what it does), so search results can show the brand properly
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE.url}/#organization`,
      name: SITE.name,
      alternateName: SITE.short,
      url: SITE.url,
      logo: `${SITE.url}/logo.png`,
      description: SITE.description,
      areaServed: { "@type": "Country", name: "India" },
      knowsAbout: ["Dentistry", "Dental implants", "Orthodontics", "Root canal treatment", "Teeth whitening", "Oral health"],
      ...(SITE.social.length && { sameAs: SITE.social }),
    },
    {
      "@type": "WebSite",
      "@id": `${SITE.url}/#website`,
      name: SITE.name,
      alternateName: SITE.short,
      url: SITE.url,
      description: SITE.description,
      inLanguage: "en-IN",
      publisher: { "@id": `${SITE.url}/#organization` },
    },
  ],
};

export const viewport: Viewport = {
  themeColor: "#04050a",
  // the site draws its own dark (and light) themes: tells Samsung Internet's and Chrome's forced dark mode to leave it alone
  colorScheme: "dark light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="obsidian-royal"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${brandSans.variable} ${geistMono.variable} ${readSans.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />
        {/* weak devices: mark the page before paint (lib/device.ts WEAK, globals.css [data-lite]). The value says why:
            forced, memory, cores, data-saver, slow-network, slow-fps (SlowCheck) or old-gpu (a phone GPU from before ~2019).
            ?lite=1 forces the light version and ?lite=0 turns it off, for testing on a given phone. */}
        <script dangerouslySetInnerHTML={{ __html: `try{(function(n,h){var q=location.search,c=n.connection||{},r="";if(/[?&]lite=0/.test(q))return;if(/[?&]lite=1/.test(q))r="forced";else if((n.deviceMemory||8)<=4)r="memory";else if((n.hardwareConcurrency||8)<=4)r="cores";else if(c.saveData)r="data-saver";else if(/2g/.test(c.effectiveType||""))r="slow-network";else if(+localStorage.getItem("fmd-slow")>Date.now())r="slow-fps";else if(matchMedia("(pointer: coarse)").matches){var g=document.createElement("canvas").getContext("webgl"),i=g&&g.getExtension("WEBGL_debug_renderer_info"),s=g?String(g.getParameter(i?i.UNMASKED_RENDERER_WEBGL:g.RENDERER)):"";if(!g||/Mali-(4\\d\\d|T\\d|G3\\d)|Adreno[^0-9]*([1-4]\\d\\d|50\\d)\\b|PowerVR (SGX|Rogue G)|Vivante|VideoCore|Tegra [234]/i.test(s))r="old-gpu";var x=g&&g.getExtension("WEBGL_lose_context");x&&x.loseContext()}if(r)h.dataset.lite=r})(navigator,document.documentElement)}catch(e){}` }} />
        {/* Samsung Internet's dark mode darkens gradients, including the ones gradient text shows through: see globals.css */}
        <script dangerouslySetInnerHTML={{ __html: `if(/SamsungBrowser/.test(navigator.userAgent))document.documentElement.dataset.samsung=""` }} />
        {/* production: mark the page so the staging-only parts (data-staging) hide before paint, and drop any old demo sign-in */}
        <script
          dangerouslySetInnerHTML={{
            __html: `if(${JSON.stringify(LIVE_HOSTS)}.includes(location.hostname)){document.documentElement.dataset.live="";try{localStorage.removeItem("fmd-demo-session")}catch(e){}}`,
          }}
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      </head>
      <body className="min-h-dvh">
        <PageTransition>{children}</PageTransition>
        <CursorFx />
        <ServiceWorker />
        <SlowCheck />
      </body>
    </html>
  );
}
