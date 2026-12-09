import { Suspense } from "react";
import { ArticleList } from "@/components/full-blog";

export default function Home() {
  return (
    <Suspense fallback={<p className="py-10 text-muted">正在加载文章列表…</p>}>
      <ArticleList />
    </Suspense>
  );
}
