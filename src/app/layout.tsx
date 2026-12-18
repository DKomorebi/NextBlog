import type { Metadata } from "next";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Header, SessionProvider } from "@/components/full-blog";
import "./globals.css";
import { themeInitScript } from "@/lib/theme";
import { localeInitScript } from "@/lib/i18n";
import { LanguageProvider } from "@/components/language-provider";
import { PageAtmosphere } from "@/components/page-atmosphere";

export const metadata: Metadata = {
  title: { default: "滴墨 · dimo · 落笔成文，滴墨成光", template: "%s · 滴墨" },
  description: "关于技术、生活与每一个值得记录的想法。",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="zh-CN"
      data-theme="dimo"
      className="group/theme scroll-smooth motion-reduce:scroll-auto"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script dangerouslySetInnerHTML={{ __html: localeInitScript }} />
      </head>
      <body>
        <PageAtmosphere />
        <NuqsAdapter>
          <LanguageProvider>
            <SessionProvider>
              <Header />
              <main className="relative z-10 mx-auto min-h-[72vh] max-w-[1040px] px-[22px] pb-[50px] md:px-[30px] md:pb-[70px]">
                {children}
              </main>
              <footer className="relative z-10 mx-[22px] max-w-[980px] border-t border-base-300 pt-[26px] pb-10 font-serif text-sm text-muted md:mx-auto">
                <span>滴墨 · dimo</span>
              </footer>
            </SessionProvider>
          </LanguageProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
