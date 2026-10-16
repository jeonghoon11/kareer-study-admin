import sharp, { type Sharp } from "sharp";
import decodeHeic from "heic-decode";
import { fail } from "../http/api-response";
import { isAllowedStudyImage, MAX_IMAGE_UPLOAD_SIZE, MAX_WEBP_SIZE } from "./study-image-policy";

const MAX_IMAGE_PIXELS = 50_000_000;
const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "mif1", "msf1"]);

export async function convertStudyImage(file: File): Promise<File> {
  if (!isAllowedStudyImage(file) || file.size === 0 || file.size > MAX_IMAGE_UPLOAD_SIZE) {
    fail("INVALID_IMAGE");
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const isHeic = bytes.toString("ascii", 4, 8) === "ftyp" && HEIC_BRANDS.has(bytes.toString("ascii", 8, 12));
    let image: Sharp;

    if (isHeic) {
      // shortcut: HEIC decoding runs on the request thread; use a worker if concurrent uploads grow.
      const images = await decodeHeic.all({ buffer: bytes });
      try {
        const primary = images[0];
        if (!primary || primary.width <= 0 || primary.height <= 0 || primary.width * primary.height > MAX_IMAGE_PIXELS) {
          fail("INVALID_IMAGE");
        }
        const { data, width, height } = await primary.decode();
        image = sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
          raw: { width, height, channels: 4 },
          limitInputPixels: MAX_IMAGE_PIXELS,
        });
      } finally {
        images.dispose();
      }
    } else {
      image = sharp(bytes, { limitInputPixels: MAX_IMAGE_PIXELS });
      const { format } = await image.metadata();
      if (format !== "jpeg" && format !== "png" && format !== "webp") fail("INVALID_IMAGE");
    }

    const webp = await image.autoOrient().webp({ quality: 90 }).toBuffer();
    if (webp.length > MAX_WEBP_SIZE) fail("INVALID_IMAGE");
    return new File([new Uint8Array(webp)], "study-checkin.webp", { type: "image/webp" });
  } catch {
    fail("INVALID_IMAGE");
  }
}
