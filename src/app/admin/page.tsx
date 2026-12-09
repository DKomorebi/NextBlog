import { Suspense } from "react";
import { ArticleList } from "@/components/full-blog";

export default function Page() {
  return (
    <Suspense fallback={<p className="py-10 text-muted">正在加载文章管理…</p>}>
      <ArticleList manage />
    </Suspense>
  );
}
