export const MAX_IMAGE_UPLOAD_SIZE = 4 * 1024 * 1024;
export const MAX_WEBP_SIZE = 3 * 1024 * 1024;
export const STUDY_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";

export function isHeicImage(file: Pick<File, "type" | "name">): boolean {
  return file.type === "image/heic" || file.type === "image/heif" ||
    /\.(heic|heif)$/i.test(file.name);
}

export function isAllowedStudyImage(file: Pick<File, "type" | "name">): boolean {
  return ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(file.type) ||
    ((!file.type || file.type === "application/octet-stream") && isHeicImage(file));
}
