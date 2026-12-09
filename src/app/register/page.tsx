import { Suspense } from "react";
import { AuthForm } from "@/components/full-blog";

export const metadata = { title: "注册" };

export default function Page() {
  return (
    <Suspense fallback={<p className="py-10 text-muted">正在加载注册页…</p>}>
      <AuthForm register />
    </Suspense>
  );
}
