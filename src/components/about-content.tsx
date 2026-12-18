"use client";

import { useI18n } from "@/components/language-provider";

export function AboutContent() {
  const { t } = useI18n();

  return (
    <div className="mx-auto mt-[25px] max-w-[740px] md:my-[15px]">
      <section className="pt-10 pb-6 md:pt-[60px] md:pb-[44px]">
        <h1 className="m-0 mb-6">{t.about.heading}</h1>
        <p className="text-muted">{t.about.subtitle}</p>
      </section>
      <div className="markdown">
        <p>{t.about.intro}</p>
        <h2>{t.about.section1Title}</h2>
        <p>{t.about.section1Body}</p>
        <h2>{t.about.section2Title}</h2>
        <p>{t.about.section2Body}</p>
      </div>
    </div>
  );
}
