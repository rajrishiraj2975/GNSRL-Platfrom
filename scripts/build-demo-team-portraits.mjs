import path from "node:path";
import sharp from "sharp";

const source = path.resolve("assets/images/masters/admin/team/demo-team-contact-sheet-v1.png");
const destination = path.resolve("public/images/admin/team");
const metadata = await sharp(source).metadata();

if (!metadata.width || !metadata.height) {
  throw new Error("The demo team contact sheet does not have readable dimensions.");
}

const columns = 4;
const rows = 3;
const cellWidth = Math.floor(metadata.width / columns);
const cellHeight = Math.floor(metadata.height / rows);
const squareSize = Math.min(cellWidth, cellHeight);

for (let index = 0; index < columns * rows; index += 1) {
  const column = index % columns;
  const row = Math.floor(index / columns);
  const left = column * cellWidth + Math.floor((cellWidth - squareSize) / 2);
  const top = row * cellHeight;
  const output = path.join(destination, `demo-team-${String(index + 1).padStart(2, "0")}.webp`);

  await sharp(source)
    .extract({ left, top, width: squareSize, height: squareSize })
    .resize(720, 720, { fit: "cover" })
    .webp({ quality: 86, effort: 5 })
    .toFile(output);
}

console.log(`Built ${columns * rows} demo team portraits in ${destination}`);
