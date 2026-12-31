import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { generateJobPostingPdf, jobPostingPdfSections } from "../src/lib/careers/job-posting-pdf";
import { jobApplicationUrl } from "../src/lib/validation/jobs";
import type { JobPosting } from "../src/types/jobs";

const posting: JobPosting = { id: "00000000-0000-4000-8000-000000000010", templateId: null, jobTitle: "Construction Team Member", jobDescription: "Description ".repeat(250), jobDuties: "Duties", experienceRequired: "Experience", schedule: "Schedule", location: "Colorado", payRange: null, status: "open", createdAt: "2026-08-29T18:00:00Z", updatedAt: "2026-08-29T18:00:00Z", publishedAt: "2026-08-29T18:00:00Z", filledAt: null, closedAt: null };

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
