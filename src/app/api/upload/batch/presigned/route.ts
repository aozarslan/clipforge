import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { getUploadPresignedUrl } from "@/lib/r2";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { PLAN_LIMITS, SUPPORTED_MIME_TYPES } from "@/lib/constants";
import { generateFileKey } from "@/lib/utils";
import { errorResponse, successResponse } from "@/lib/validations";

const MB = 1024 * 1024;
const MAX_ABSOLUTE_SIZE = 2048 * MB;
const MAX_BATCH_SIZE = 10;

const bodySchema = z.object({
  files: z
    .array(
      z.object({
        fileName: z.string().min(1).max(255),
        fileType: z.string().refine((v) => SUPPORTED_MIME_TYPES.includes(v), {
          message: "Unsupported file type",
        }),
        fileSize: z.number().int().positive().max(MAX_ABSOLUTE_SIZE),
      })
    )
    .min(1)
    .max(MAX_BATCH_SIZE),
});

export async function POST(request: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  // Rate limit: 10 batch presigns per 10 minutes
  const rl = await rateLimit(`upload:batch:presigned:${authUser.id}`, 10, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Too many requests."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id: authUser.id } });
  if (!user) {
    return NextResponse.json(errorResponse("User not found"), { status: 404 });
  }

  // Credit check: need enough for the entire batch
  const creditsRemaining = user.creditsLimit - user.creditsUsed;
  if (creditsRemaining < body.files.length) {
    return NextResponse.json(
      errorResponse(
        `Not enough credits. You have ${creditsRemaining} credit${creditsRemaining === 1 ? "" : "s"} but are uploading ${body.files.length} files.`
      ),
      { status: 402 }
    );
  }

  // Per-file plan size check
  const limits = PLAN_LIMITS[user.plan];
  const maxBytes = limits.maxFileSizeMb * MB;
  for (const f of body.files) {
    if (f.fileSize > maxBytes) {
      return NextResponse.json(
        errorResponse(
          `"${f.fileName}" exceeds the ${limits.maxFileSizeMb} MB limit for your ${user.plan} plan.`
        ),
        { status: 413 }
      );
    }
  }

  // Create the batch record
  const batch = await prisma.batch.create({
    data: { userId: user.id },
    select: { id: true },
  });

  // Create a project + presigned URL for each file
  const items = await Promise.all(
    body.files.map(async (f) => {
      const fileKey = generateFileKey(user.id, "uploads", f.fileName);
      const [uploadUrl, project] = await Promise.all([
        getUploadPresignedUrl(fileKey, f.fileType, 3600),
        prisma.project.create({
          data: {
            userId: user.id,
            sourceFileKey: fileKey,
            status: "UPLOADING",
            batchId: batch.id,
          },
          select: { id: true },
        }),
      ]);
      return { projectId: project.id, fileKey, uploadUrl };
    })
  );

  return NextResponse.json(
    successResponse({ batchId: batch.id, items }),
    { headers: rateLimitHeaders(rl) }
  );
}
