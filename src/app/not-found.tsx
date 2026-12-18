"use client";

import Link from "next/link";
import { useI18n } from "@/components/language-provider";

export default function NotFound() {
  const { t } = useI18n();

  return (
    <main className="px-6 py-28 text-center">
      <p className="font-mono text-sm text-accent">404 / PAGE NOT FOUND</p>
      <h1 className="mt-5 text-3xl font-bold">{t.notFound.heading}</h1>
      <p className="mt-4 text-sm text-muted">{t.notFound.desc}</p>
      <Link
        href="/"
        className="btn btn-primary mt-8 inline-flex rounded-full px-6 text-sm font-normal transition-all duration-300 ease-out"
      >
        {t.common.backHome}
      </Link>
    </main>
  );
}
