import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { PDFDocument, type PDFFont, type PDFPage, rgb } from "pdf-lib";
import { jobApplicationUrl } from "@/lib/validation/jobs";
import type { JobPosting } from "@/types/jobs";

const WIDTH = 612, HEIGHT = 792, MARGIN = 54, CONTENT = WIDTH - MARGIN * 2;
const ORANGE = rgb(170 / 255, 97 / 255, 39 / 255), NAVY = rgb(11 / 255, 23 / 255, 36 / 255), MUTED = rgb(.42, .42, .42);

function wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (!paragraph) { lines.push(""); continue; }
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        if (font.widthOfTextAtSize(line + character, size) > maxWidth) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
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

export async function generateJobPostingPdf(posting: JobPosting, benefits: string[] = []) {
  const qrTarget = jobApplicationUrl();
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  const font = await document.embedFont(await readFile(path.join(process.cwd(), "public", "fonts", "Geist-Regular.ttf")), { subset: true });
  const logo = await document.embedPng(await readFile(path.join(process.cwd(), "public", "logos", "AXE BUILD LOGO.png")));
  const logoSize = logo.scaleToFit(100, 42);
  const qr = await document.embedPng(await QRCode.toBuffer(qrTarget, { type: "png", width: 210, margin: 3, errorCorrectionLevel: "M", color: { dark: "#0B1724", light: "#FFFFFF" } }));
  document.setTitle(`Axe Build Job Posting — ${posting.jobTitle}`); document.setAuthor("Axe Build, LLC"); document.setSubject("Employment opportunity");
  let page!: PDFPage, y = 0;
  const addPage = () => {
    page = document.addPage([WIDTH, HEIGHT]);
    page.drawRectangle({ x: 0, y: HEIGHT - 18, width: WIDTH, height: 18, color: ORANGE });
    page.drawImage(logo, { x: MARGIN, y: HEIGHT - 30 - logoSize.height, ...logoSize });
    y = HEIGHT - 104;
  };
  const ensure = (height: number) => { if (y - height < MARGIN) addPage(); };
  const rowHeight = 15;
  const lines = (text: string, size = 10.5, lineHeight = rowHeight) => {
    for (const line of wrap(text, font, size, CONTENT)) {
      ensure(lineHeight);
      page.drawText(line, { x: MARGIN, y, size, font, color: NAVY });
      y -= lineHeight;
    }
  };
  const headingGap = 10;
  const labelToText = 18;
  const headingHeight = headingGap + labelToText;
  const sectionMinimum = headingHeight + rowHeight;
  const label = (title: string, x: number) => {
    page.drawRectangle({ x, y: y + 2, width: 22, height: 2, color: ORANGE });
    page.drawText(title, { x: x + 30, y, size: 9, font, color: NAVY });
  };
  const heading = (title: string, required = sectionMinimum) => {
    ensure(required);
    y -= headingGap;
    label(title, MARGIN);
    y -= labelToText;
  };
  const gap = 24;
  const layoutColumns = (values: string[], size: number) => {
    const width = (CONTENT - gap * (values.length - 1)) / values.length;
    return values.map((value, index) => ({
      x: MARGIN + index * (width + gap),
      lines: value ? wrap(value, font, size, width) : [],
    }));
  };
  const drawColumns = (columns: ReturnType<typeof layoutColumns>, size: number) => {
    const rows = Math.max(...columns.map(column => column.lines.length));
    for (let index = 0; index < rows; index++) {
      ensure(rowHeight);
      for (const column of columns) {
        const text = column.lines[index];
        if (text) page.drawText(text, { x: column.x, y, size, font, color: NAVY });
      }
      y -= rowHeight;
    }
  };
  const columns = (left: string, right: string, labels = false) => {
    const size = labels ? 10.5 : 11;
    const pair = layoutColumns([left, right], size);
    if (labels) {
      ensure(sectionMinimum);
      y -= headingGap;
      label("LOCATION", MARGIN);
      if (right) label("PAY RANGE", pair[1].x);
      y -= labelToText;
    }
    drawColumns(pair, size);
  };
  addPage();
  lines(posting.jobTitle, 24, 29);
  const payRange = posting.payRange ? displayPayRange(posting.payRange) : "";
  columns(posting.location, payRange);
  for (const [title, text] of jobPostingPdfSections(posting)) {
    if (title === "LOCATION" || title === "PAY RANGE") continue;
    heading(title);
    lines(text);
  }
  if (posting.benefitted) {
    if (!benefits.length) throw new Error("Standard benefits are required.");
    const count = 3;
    const perColumn = Math.floor(benefits.length / count);
    const remainder = benefits.length % count;
    const groups = Array.from({ length: count }, (_, index) => {
      const start = index * perColumn + Math.min(index, remainder);
      const length = perColumn + (index < remainder ? 1 : 0);
      return benefits.slice(start, start + length).map(item => "•  " + item).join("\n");
    });
    const benefitsLayout = layoutColumns(groups, 11);
    const rows = Math.max(...benefitsLayout.map(column => column.lines.length));
    // Keep a normal package together with the location and pay labels.
    const packageHeight = headingHeight + rows * rowHeight + sectionMinimum;
    heading("BENEFITS", Math.min(HEIGHT - 104 - MARGIN, packageHeight));
    drawColumns(benefitsLayout, 11);
  }
  columns(posting.location, payRange, true);
  // The last row already advanced the cursor one line below its baseline.
  const applyHeight = 122;
  const applyGap = 10;
  ensure(applyGap + applyHeight);
  const top = y - applyGap;
  const textX = MARGIN + 130;
  page.drawRectangle({ x: MARGIN, y: top - applyHeight, width: CONTENT, height: applyHeight, color: rgb(.96, .96, .95) });
  page.drawImage(qr, { x: MARGIN + 10, y: top - 112, width: 102, height: 102 });
  page.drawText("APPLY ONLINE", { x: textX, y: top - 35, size: 13, font, color: NAVY });
  page.drawText("Scan to view current opportunities and apply.", { x: textX, y: top - 57, size: 9, font, color: MUTED });
  page.drawText(qrTarget, { x: textX, y: top - 78, size: 9, font, color: ORANGE });
  const bytes = await document.save();
  return { bytes, filename: filename(posting.jobTitle), qrTarget };
}
