import { Suspense } from "react";
import { WeatherPage } from "@/components/weather-page";

export const metadata = {
  title: "天气",
  description: "通过后端代理对接和风天气（QWeather）API 的实时天气与多日预报页面。",
};

export default function WeatherRoute() {
  return (
    <Suspense fallback={<p className="py-10 text-muted">正在加载天气页面…</p>}>
      <WeatherPage />
    </Suspense>
  );
}
