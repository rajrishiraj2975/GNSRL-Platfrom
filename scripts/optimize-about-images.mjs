import sharp from "sharp";
import { optimizeImageManifest } from "./image-optimizer.mjs";

const masters = [
  {
    input: "assets/images/masters/pages/about/hero/about-people-shared-value-transparent.png",
    output: "assets/images/masters/pages/about/hero/about-people-shared-value-transparent-4k.png",
    width: 3840,
  },
  {
    input: "assets/images/masters/pages/about/sections/about-connected-disciplines-transparent.png",
    output: "assets/images/masters/pages/about/sections/about-connected-disciplines-transparent-4k.png",
    width: 3840,
  },
];

for (const master of masters) {
  await sharp(master.input)
    .resize({ fit: "inside", kernel: "lanczos3", width: master.width })
    .png({ compressionLevel: 9, palette: false })
    .toFile(master.output);
}

await optimizeImageManifest("aboutImages.json", "About page image");
