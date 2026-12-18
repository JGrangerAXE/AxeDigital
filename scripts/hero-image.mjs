import fs from "node:fs";
import sharp from "sharp";

const [action, input, output] = process.argv.slice(2);
const allowedFormats = new Set(["jpeg", "png", "webp"]);

async function inspect(file) {
  const metadata = await sharp(file, { failOn: "error" }).metadata();
  if (!allowedFormats.has(metadata.format)) {
    throw new Error(`Unsupported image format: ${metadata.format ?? "unknown"}. Use JPG, JPEG, PNG, or WebP.`);
  }
  if (!metadata.width || !metadata.height) throw new Error("The image has no readable dimensions.");
  const swapsDimensions = [5, 6, 7, 8].includes(metadata.orientation);
  return {
    format: metadata.format,
    width: swapsDimensions ? metadata.height : metadata.width,
    height: swapsDimensions ? metadata.width : metadata.height,
    orientation: metadata.orientation ?? 1,
    hasExif: Boolean(metadata.exif),
    hasIccProfile: Boolean(metadata.icc),
    hasIptc: Boolean(metadata.iptc),
    hasXmp: Boolean(metadata.xmp),
    size: fs.statSync(file).size,
  };
}

try {
  if (action === "inspect") {
    console.log(JSON.stringify(await inspect(input)));
  } else if (action === "convert") {
    const source = await inspect(input);
    await sharp(input, { failOn: "error" })
      .rotate()
      .resize({ width: 2400, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84, effort: 5, smartSubsample: true })
      .toFile(output);
    const result = await sharp(output, { failOn: "error" }).metadata();
    if (result.format !== "webp" || !result.width || !result.height) {
      throw new Error("Converted output failed WebP validation.");
    }
    console.log(JSON.stringify({
      source: { width: source.width, height: source.height, format: source.format },
      output: { width: result.width, height: result.height, format: result.format, size: fs.statSync(output).size },
    }));
  } else {
    throw new Error("Usage: hero-image.mjs <inspect|convert> <input> [output]");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
