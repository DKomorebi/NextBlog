import { Suspense } from "react";
import { ArticleList } from "@/components/full-blog";

export const metadata = { title: "文章归档" };

export default function Archive() {
  return (
    <Suspense fallback={<p className="py-10 text-muted">正在加载文章归档…</p>}>
      <ArticleList archive />
    </Suspense>
  );
}
