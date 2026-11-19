import { getCloudflareContext } from "@opennextjs/cloudflare";
import { ApiError, fail } from "../http/api-response";
import { isAllowedStudyImage, MAX_IMAGE_UPLOAD_SIZE, MAX_WEBP_SIZE } from "./study-image-policy";

const MAX_IMAGE_PIXELS = 50_000_000;
type ImagesBinding = {
  info(stream: ReadableStream<Uint8Array>): Promise<{ width: number; height: number; format: string }>;
  input(stream: ReadableStream<Uint8Array>): {
    output(options: { format: "image/webp"; quality: number; anim: boolean }): Promise<{ response(): Response }>;
  };
};

export async function convertStudyImage(file: File): Promise<File> {
  if (!isAllowedStudyImage(file) || file.size === 0 || file.size > MAX_IMAGE_UPLOAD_SIZE) fail("INVALID_IMAGE");

  try {
    const images = (getCloudflareContext().env as unknown as { IMAGES: ImagesBinding }).IMAGES;
    const info = await images.info(file.stream());
    if (!["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(info.format)) fail("INVALID_IMAGE");
    if (!info.width || !info.height || info.width * info.height > MAX_IMAGE_PIXELS) fail("INVALID_IMAGE");
    const response = (await images.input(file.stream()).output({ format: "image/webp", quality: 90, anim: false })).response();
    if (!response.ok) fail("INVALID_IMAGE");
    const webp = await response.arrayBuffer();
    if (webp.byteLength === 0 || webp.byteLength > MAX_WEBP_SIZE) fail("INVALID_IMAGE");
    return new File([webp], "study-checkin.webp", { type: "image/webp" });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (typeof error === "object" && error !== null && "code" in error && error.code === 9412) fail("INVALID_IMAGE");
    fail("UPLOAD_FAILED");
  }
}
