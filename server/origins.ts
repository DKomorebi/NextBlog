export function appOrigins(value = "http://localhost:3000") {
  return value.split(",").map((entry) => {
    const url = new URL(entry.trim());
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash
    ) {
      throw new Error("APP_ORIGIN 只接受以逗号分隔的 HTTP 或 HTTPS 来源");
    }
    return url.origin;
  });
}
