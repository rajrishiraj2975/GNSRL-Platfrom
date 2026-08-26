export const adminImageMaximumBytes = 4 * 1024 * 1024;
export const adminImageAccept = "image/jpeg,image/png,image/webp";
export const adminImageTypeLabel = "JPG, PNG or WebP";
export type AdminImageContext = "content" | "insight" | "profile" | "partner";

type ImageCrop = { sourceX: number; sourceY: number; sourceSize: number; outputSize: number };

export const validateAdminImage = (file: File) => {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error(`Upload a ${adminImageTypeLabel} image.`);
  }
  if (file.size > adminImageMaximumBytes) {
    throw new Error("Image exceeds the 4 MB upload limit.");
  }
};

export const insightCardImageCrop = (width: number, height: number): ImageCrop => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("The image dimensions could not be read.");
  }
  const sourceSize = Math.min(width, height);
  const sourceX = Math.round((width - sourceSize) / 2);
  // Portraits are biased upward so a centred face remains inside every card crop.
  const sourceY = Math.round((height - sourceSize) * 0.2);
  return { sourceX, sourceY, sourceSize, outputSize: Math.min(1200, sourceSize) };
};

const imageFileName = (file: File) => `${file.name.replace(/\.[^.]+$/, "") || "insight"}-card.webp`;

export const prepareAdminImage = async (file: File, context: AdminImageContext) => {
  validateAdminImage(file);
  if (context !== "insight") return file;

  const image = await createImageBitmap(file);
  try {
    const crop = insightCardImageCrop(image.width, image.height);
    const canvas = document.createElement("canvas");
    canvas.width = crop.outputSize;
    canvas.height = crop.outputSize;
    const drawingContext = canvas.getContext("2d");
    if (!drawingContext) throw new Error("This browser could not prepare the image.");
    drawingContext.drawImage(
      image,
      crop.sourceX,
      crop.sourceY,
      crop.sourceSize,
      crop.sourceSize,
      0,
      0,
      crop.outputSize,
      crop.outputSize,
    );
    const prepared = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("This browser could not prepare the image.")),
      "image/webp",
      0.9,
    ));
    const result = new File([prepared], imageFileName(file), { type: "image/webp" });
    validateAdminImage(result);
    return result;
  } finally {
    image.close();
  }
};
