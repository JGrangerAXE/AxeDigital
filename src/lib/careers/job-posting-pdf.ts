import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { PDFDocument, type PDFFont, StandardFonts, rgb } from "pdf-lib";
import { jobApplicationUrl } from "@/lib/validation/jobs";
import type { JobPosting } from "@/types/jobs";

const WIDTH = 612, HEIGHT = 792, MARGIN = 38, CONTENT = WIDTH - MARGIN * 2;
const ORANGE = rgb(170 / 255, 97 / 255, 39 / 255), NAVY = rgb(11 / 255, 23 / 255, 36 / 255);

function wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (!paragraph.trim()) continue;
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      if (font.widthOfTextAtSize(word, size) > maxWidth) return null;
      line = word;
    }
    if (line) lines.push(line);
  }
  return lines;
}

function filename(title: string) { return `Axe_Job_${title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 70) || "Posting"}.pdf`; }

function displayPayRange(value: string) {
  const amount = value.replace(/\bUSD\s*\$?\s*(?=\d)/gi, "$");
  return amount.replace(/(\$\d[\d,.]*\s*(?:to|[-–—])\s*)(?=\d)/gi, "$1$");
}

export function jobPostingPdfSections(posting: JobPosting) {
  return [
    ["JOB DESCRIPTION", posting.jobDescription], ["JOB DUTIES", posting.jobDuties],
    ["EXPERIENCE REQUIRED", posting.experienceRequired], ["SCHEDULE", posting.schedule], ["LOCATION", posting.location],
    ...(posting.payRange ? [["PAY RANGE", displayPayRange(posting.payRange)]] : []),
  ] as Array<[string, string]>;
}

export class FlyerValidationError extends Error {}

export async function generateJobPostingPdf(posting: JobPosting, benefits: string[] = []) {
  const qrTarget = jobApplicationUrl();
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  const font = await document.embedFont(await readFile(path.join(process.cwd(), "public", "fonts", "Geist-Regular.ttf")), { subset: true });
  const logo = await document.embedPng(await readFile(path.join(process.cwd(), "public", "logos", "AXE BUILD LOGO.png")));
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const page = document.addPage([WIDTH, HEIGHT]);
  document.setTitle(`Axe Build — ${posting.jobTitle}`);
  document.setAuthor("Axe Build, LLC");

  // Reserve the header and QR panel, then measure all copy before painting it.
  const footer = 626;
  const pale = rgb(.965, .957, .945);
  const box = (x: number, top: number, width: number, height: number, color = ORANGE) =>
    page.drawRectangle({ x, y: HEIGHT - top - height, width, height, color });
  const print = (text: string, x: number, baseline: number, size: number, face = font, color = NAVY) =>
    page.drawText(text, { x, y: HEIGHT - baseline, size, font: face, color });

  if (posting.benefitted && !benefits.length) {
    throw new FlyerValidationError("Standard benefits are required. Complete Standard Benefits before downloading.");
  }
  const facts: [string, string][] = [];
  if (posting.payRange) facts.push(["PAY RANGE", displayPayRange(posting.payRange)]);
  facts.push(["LOCATION", posting.location], ["SCHEDULE", posting.schedule]);
  // Only discard whole-field repeats. A later sentence may qualify an earlier one.
  const sections: [string, string][] = [];
  const description = posting.jobDescription.trim();
  const repeated = [posting.jobTitle, posting.jobDuties, posting.experienceRequired, ...facts.map(([, value]) => value)];
  if (!repeated.some(value => value.trim() === description)) {
    sections.push(["THE OPPORTUNITY", description]);
  }
  sections.push(["WHAT YOU’LL DO", posting.jobDuties], ["QUALIFICATIONS", posting.experienceRequired]);

  const benefitFields = posting.benefitted ? benefits.map(item => ["Standard Benefits", item]) : [];
  const supported = new Set(font.getCharacterSet());
  for (const [label, value] of [["job title", posting.jobTitle], ...facts, ...sections, ...benefitFields]) {
    if (Array.from(value).some(char => !/\s/.test(char) && !supported.has(char.codePointAt(0) ?? 0))) {
      throw new FlyerValidationError(`Replace unsupported characters in ${label} before printing.`);
    }
  }

  function layout(size: number) {
    const leading = size * 1.34;
    const titleSize = size * 2.16;
    let title = wrap(posting.jobTitle, font, titleSize, CONTENT);
    if (!title?.length || title.length > 3) throw new FlyerValidationError("Shorten the job title to fit three flyer lines.");

    // Balance a two-line headline without splitting words or changing the copy.
    if (title.length === 2) {
      const target = font.widthOfTextAtSize(posting.jobTitle, titleSize) / 2;
      const balanced = wrap(posting.jobTitle, font, titleSize, target + titleSize * 2);
      if (balanced?.length === 2) title = balanced;
    }

    function measure(label: string, value: string, width: number, points: number) {
      const lines = wrap(value, font, points, width);
      if (!lines?.length) throw new FlyerValidationError(`Check ${label} for missing text or an oversized word.`);
      return lines;
    }
    const details = facts.map(([label, value]) => ({
      label, lines: measure(label, value, CONTENT - 128, size + 1),
    }));
    const body = sections.map(([label, value]) => ({
      label, lines: measure(label, value, CONTENT - 18, size),
    }));
    const columns: string[][] = [];
    const columnWidth = CONTENT / 3;
    if (posting.benefitted) {
      benefits.forEach((item, i) => {
        const index = i % 3;
        columns[index] ??= [];
        const lines = measure("Standard Benefits", item, columnWidth - 23, size - 1);
        columns[index].push(...lines.map((line, j) => j ? "   " + line : "•  " + line));
      });
    }
    const rows = Math.max(0, ...columns.map(column => column.length));
    const factsHeight = 15 + details.reduce((sum, item) => sum + item.lines.length * (leading + 1) + 5, 0);
    const bodyHeight = body.reduce((sum, item) => sum + 17 + item.lines.length * leading, 0);
    const used = 122 + title.length * titleSize * 1.16 + factsHeight + bodyHeight + (rows ? 17 + rows * leading : 0);
    const gap = (footer - used) / (body.length + (rows ? 2 : 1));
    if (gap < 9) {
      const longest = [...details, ...body, { label: "Standard Benefits", lines: Array(rows) }].sort((a, b) => b.lines.length - a.lines.length)[0];
      throw new FlyerValidationError(`Flyer exceeds one Letter page. Review ${longest.label} for length. Keep all required terms.`);
    }

    let top = 122;
    for (const line of title) {
      print(line, MARGIN, top + titleSize * .82, titleSize);
      top += titleSize * 1.16;
    }
    box(MARGIN, top, CONTENT, factsHeight, pale);
    box(MARGIN, top, 4, factsHeight);
    top += 10;
    for (const detail of details) {
      print(detail.label, MARGIN + 14, top + size, 11, bold, ORANGE);
      for (const line of detail.lines) {
        print(line, MARGIN + 116, top + size, size + 1);
        top += leading + 1;
      }
      top += 5;
    }
    top += 5;
    function heading(label: string) {
      top += gap;
      box(MARGIN, top + 1, 8, 11);
      print(label, MARGIN + 18, top + 12, 13, bold);
      top += 17;
    }
    for (const section of body) {
      heading(section.label);
      for (const line of section.lines) {
        print(line, MARGIN + 18, top + size, size);
        top += leading;
      }
    }
    if (rows) {
      heading("BENEFITS");
      columns.forEach((column, i) => column.forEach((line, row) =>
        print(line, MARGIN + 12 + i * columnWidth, top + size + row * leading, size - 1)));
    }
  }

  for (const size of [16, 15, 14, 13, 12, 11]) {
    try {
      layout(size);
      break;
    } catch (error) {
      if (!(error instanceof FlyerValidationError) || size === 11) throw error;
    }
  }
  const logoSize = logo.scaleToFit(144, 64);
  page.drawImage(logo, { x: MARGIN, y: HEIGHT - 94, ...logoSize });
  const headline = "NOW HIRING";
  print(headline, WIDTH - MARGIN - bold.widthOfTextAtSize(headline, 45), 79, 45, bold, ORANGE);
  box(MARGIN, 105, CONTENT, 3);
  const qr = await document.embedPng(await QRCode.toBuffer(qrTarget, {
    type: "png", scale: 12, margin: 4, errorCorrectionLevel: "M",
  }));
  box(MARGIN, footer, CONTENT, 3);
  page.drawImage(qr, { x: WIDTH - MARGIN - 134, y: HEIGHT - footer - 140, width: 134, height: 134 });
  print("SCAN TO APPLY", MARGIN, footer + 51, 30, bold, ORANGE);
  print("Read the full job posting and apply online.", MARGIN, footer + 78, 15);
  print(qrTarget, MARGIN, footer + 105, 14);
  const bytes = await document.save();
  return { bytes, filename: filename(posting.jobTitle), qrTarget };
}
