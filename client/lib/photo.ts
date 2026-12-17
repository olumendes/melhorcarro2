import { apiUrl } from "@/lib/api";

const MAX_BYTES = 300 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export function vehiclePhotoSrc(vehicle: { id: string; imagem?: string; temFoto?: boolean }) {
  if (vehicle.temFoto) return apiUrl(`/api/vehicles/${vehicle.id}/foto`);
  if (/^https?:\/\//i.test(vehicle.imagem || "")) return vehicle.imagem || "";
  return "";
}

export async function compressPhoto(file: File): Promise<Blob> {
  if (!ALLOWED.has(file.type)) {
    throw new Error("Use uma foto JPG, PNG ou WebP.");
  }
  const bitmap = await createImageBitmap(file);
  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não consegui preparar a foto.");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  let quality = 0.85;
  let blob = await canvasBlob(canvas, quality);
  while (blob && blob.size > MAX_BYTES && quality > 0.45) {
    quality = Math.round((quality - 0.1) * 100) / 100;
    blob = await canvasBlob(canvas, quality);
  }
  if (!blob || blob.size > MAX_BYTES) {
    throw new Error("A foto ficou maior que 300 KB. Escolha uma imagem menor.");
  }
  return blob;
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}
