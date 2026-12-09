import { Suspense } from "react";
import { AuthForm } from "@/components/full-blog";

export const metadata = { title: "登录" };

export default function Page() {
  return (
    <Suspense fallback={<p className="py-10 text-muted">正在加载登录页…</p>}>
      <AuthForm />
    </Suspense>
  );
}
