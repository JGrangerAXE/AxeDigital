import test from "node:test";
import QRCode from "qrcode";
import assert from "node:assert/strict";
import { PDFDocument, PDFPage } from "pdf-lib";
import { generateJobPostingPdf, jobPostingPdfSections } from "../src/lib/careers/job-posting-pdf";
import { jobApplicationUrl } from "../src/lib/validation/jobs";
import type { JobPosting } from "../src/types/jobs";

const posting: JobPosting = { benefitted: false, id: "00000000-0000-4000-8000-000000000010", templateId: null, jobTitle: "Construction Team Member", jobDescription: "Description ".repeat(250), jobDuties: "Duties", experienceRequired: "Experience", schedule: "Schedule", location: "Colorado", payRange: null, status: "open", createdAt: "2026-08-29T18:00:00Z", updatedAt: "2026-08-29T18:00:00Z", publishedAt: "2026-08-29T18:00:00Z", filledAt: null, closedAt: null };

test("the Structural Steel flyer fits all ten benefits and the application block on one Letter page", async () => {
  const generated = await generateJobPostingPdf({
    ...posting,
    jobTitle: "Structural Steel Welders and Machine Operators",
    jobDescription: "Axe Build is expanding its Structural Steel Fabrication Team in Sheridan, Wyoming. We offer opportunities to learn, grow, and receive technical training and certifications. Incentive pay is available in addition to regular wages.",
    jobDuties: "Structural steel fabrication, including welding and machine-operation work. Specific assignments depend on the position and experience.",
    experienceRequired: "Minimum 3 months of experience listed. Experience preferred; training available for suitable candidates. Minimum age: 18 years.",
    schedule: "Full-time, on-site. Three 12-hour shifts per week (36 hours worked, 40 hours paid), with four days off. Optional additional days and overtime.",
    location: "Sheridan, Wyoming",
    payRange: "$20.00–$45.00 per hour",
    benefitted: true,
  }, [
    "Medical insurance", "Dental insurance", "Vision insurance", "Life insurance", "401(k)",
    "Vacation", "Paid holidays", "Short-term disability", "Long-term disability", "Paid time off",
  ]);
  const document = await PDFDocument.load(generated.bytes);
  assert.equal(document.getPageCount(), 1);
  assert.deepEqual(document.getPage(0).getSize(), { width: 612, height: 792 });
});

test("a short branded posting with pay and a wrapped title fits on one Letter page", async () => {
  const generated = await generateJobPostingPdf({
    ...posting,
    jobTitle: "Construction Team Member and Equipment Operator",
    jobDescription: "Work with the field crew.",
    payRange: "$20–$30",
  });
  const document = await PDFDocument.load(generated.bytes);
  assert.equal(document.getPageCount(), 1);
  assert.deepEqual(document.getPage(0).getSize(), { width: 612, height: 792 });
});

test("job PDF is readable across pages and contains the approved QR destination", async () => {
  const generated = await generateJobPostingPdf(posting);
  assert.equal(generated.qrTarget, jobApplicationUrl()); assert.match(generated.filename, /^Axe_Job_Construction_Team_Member\.pdf$/);
  const document = await PDFDocument.load(generated.bytes); assert.ok(document.getPageCount() >= 2); assert.equal(document.getAuthor(), "Axe Build, LLC");
});
test("job PDF omits a blank pay range and includes it when populated", () => {
  assert.equal(jobPostingPdfSections(posting).some(([title]) => title === "PAY RANGE"), false);
  assert.equal(jobPostingPdfSections({ ...posting, payRange: "$20–$30" }).some(([title]) => title === "PAY RANGE"), true);
});

test("job PDF displays USD pay ranges with dollar signs", () => {
  assert.deepEqual(
    jobPostingPdfSections({ ...posting, payRange: "USD 25 to 32 per hour" }).at(-1),
    ["PAY RANGE", "$25 to $32 per hour"],
  );
  assert.deepEqual(
    jobPostingPdfSections({ ...posting, payRange: "$25–$32 per hour" }).at(-1),
    ["PAY RANGE", "$25–$32 per hour"],
  );
});

test("benefits fit short postings, paginate long postings and are ignored when unchecked", async t => {
  const draw = t.mock.method(PDFPage.prototype, "drawText");
  const qr = t.mock.method(QRCode, "toBuffer");
  const benefits = Array.from({ length: 10 }, (_, i) => "Benefit " + i);
  const short = { ...posting, jobDescription: "Build with our crew.", payRange: "USD 25 to 32" };
  const enabled = await generateJobPostingPdf({ ...short, benefitted: true }, benefits);
  assert.equal((await PDFDocument.load(enabled.bytes)).getPageCount(), 1);
  assert.equal(enabled.qrTarget, jobApplicationUrl());
  assert.equal(qr.mock.calls[0].arguments[0], enabled.qrTarget);
  const labels = () => draw.mock.calls.map(call => call.arguments[0]);
  const text = labels();
  assert.ok(text.includes("BENEFITS"));
  assert.ok(text.indexOf("BENEFITS") < text.indexOf("LOCATION"));
  for (const item of benefits) assert.ok(text.some(line => line.endsWith(item)));
  const positions = draw.mock.calls
    .filter(call => call.arguments[0].startsWith("•"))
    .map(call => call.arguments[1]?.x);
  const counts = [...new Set(positions)].map(x => positions.filter(value => value === x).length);
  assert.deepEqual(counts, [4, 3, 3]);
  assert.ok(text.includes(enabled.qrTarget));
  draw.mock.resetCalls();
  const long = await generateJobPostingPdf({ ...posting, benefitted: true }, benefits);
  assert.ok(labels().includes("BENEFITS"));
  draw.mock.resetCalls();
  assert.ok((await PDFDocument.load(long.bytes)).getPageCount() >= 2);
  await assert.rejects(generateJobPostingPdf({ ...short, benefitted: true }), /benefits are required/);
  const omitted = await generateJobPostingPdf(short, benefits);
  assert.equal((await PDFDocument.load(omitted.bytes)).getPageCount(), 1);
  assert.ok(!labels().includes("BENEFITS"));
});
