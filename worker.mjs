import app from "./.open-next/worker.js";
import { MAX_IMAGE_UPLOAD_SIZE } from "./src/shared/images/study-image-policy.ts";

export * from "./.open-next/worker.js";

function tooLarge() {
  return Response.json({ error: { code: "PAYLOAD_TOO_LARGE", message: "요청이 너무 커요. 인증 사진은 4MiB 이하로 선택해 주세요." } }, { status: 413 });
}

const worker = {
  async fetch(request, env, ctx) {
    const isRead = request.method === "GET" || request.method === "HEAD";
    const origin = request.headers.get("Origin");
    if (!isRead && origin !== null && origin !== new URL(request.url).origin) {
      return Response.json({ error: { code: "INVALID_ORIGIN", message: "취준스 화면에서 다시 시도해 주세요." } }, { status: 403 });
    }
    const limiter = isRead ? env.READ_LIMIT : env.WRITE_LIMIT;
    const key = request.headers.get("CF-Connecting-IP") ?? "unknown";
    if (!(await limiter.limit({ key })).success) {
      return Response.json({ error: { code: "RATE_LIMITED", message: "요청이 많아요. 1분 후 다시 시도해 주세요." } }, {
        status: 429,
        headers: { "Retry-After": "60", "Cache-Control": "no-store" },
      });
    }

    if (!isRead && request.body) {
      const multipart = request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data");
      const limit = multipart ? MAX_IMAGE_UPLOAD_SIZE + 64 * 1024 : 16 * 1024;
      const length = request.headers.get("content-length");
      if (length !== null && Number(length) > limit) return tooLarge();

      // Streaming uploads may have no Content-Length. Bound them before Next buffers the body.
      if (length === null) {
        const reader = request.body.getReader();
        const chunks = [];
        let size = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > limit) {
            void reader.cancel();
            return tooLarge();
          }
          chunks.push(value);
        }
        request = new Request(request, { body: new Blob(chunks) });
      }
    }

    return app.fetch(request, env, ctx);
  },
};

export default worker;
