import { NextResponse } from "next/server";
import { AdminAuthenticationError, requireCareersAdmin } from "@/lib/admin/careers-auth";
import { JobAdminRepository, getStandardBenefits } from "@/lib/careers/job-repository";
import { FlyerValidationError, generateJobPostingPdf } from "@/lib/careers/job-posting-pdf";

export const runtime = "nodejs";
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireCareersAdmin(request);
    const posting = await new JobAdminRepository().getPosting((await params).id);
    const generated = await generateJobPostingPdf(posting, posting.benefitted ? await getStandardBenefits() : []);
    return new NextResponse(Buffer.from(generated.bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${generated.filename}"`, "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof FlyerValidationError) {
      return NextResponse.json({ ok: false, message: error.message }, { status: 422 });
    }
    const status = error instanceof AdminAuthenticationError ? 401 : 404;
    return NextResponse.json({ ok: false, message: status === 401 && error instanceof Error ? error.message : "Posting PDF could not be generated." }, { status });
  }
}
