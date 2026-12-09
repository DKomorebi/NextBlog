import { Suspense } from "react";
import { ArticleReader } from "@/components/full-blog";

export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<p className="py-10 text-muted">正在打开文章…</p>}>
      <ArticleReader slug={(await params).slug} />
    </Suspense>
  );
}
