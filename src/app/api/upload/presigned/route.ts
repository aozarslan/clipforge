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
const MAX_ABSOLUTE_SIZE = 2048 * MB; // 2 GB hard cap

const bodySchema = z.object({
  fileName: z.string().min(1).max(255),
  fileType: z.string().refine((v) => SUPPORTED_MIME_TYPES.includes(v), {
    message: "Unsupported file type",
  }),
  fileSize: z.number().int().positive().max(MAX_ABSOLUTE_SIZE, {
    message: "File exceeds the 2 GB maximum",
  }),
});

export async function POST(request: NextRequest) {
  // 1. Auth
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  // 2. Rate limit — 10 presigned URL requests per 10 minutes per user
  const rl = await rateLimit(`upload:presigned:${authUser.id}`, 10, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Too many requests. Please wait before uploading again."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  // 3. Parse & validate body
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // 4. Fetch user from DB for plan limits
  const user = await prisma.user.findUnique({ where: { id: authUser.id } });
  if (!user) {
    return NextResponse.json(errorResponse("User not found"), { status: 404 });
  }

  // 5. Credit check
  if (user.creditsUsed >= user.creditsLimit) {
    return NextResponse.json(
      errorResponse("Credit limit reached. Upgrade your plan to continue."),
      { status: 402 }
    );
  }

  // 6. Plan file-size check
  const limits = PLAN_LIMITS[user.plan];
  const maxBytes = limits.maxFileSizeMb * MB;
  if (body.fileSize > maxBytes) {
    return NextResponse.json(
      errorResponse(
        `File size exceeds the ${limits.maxFileSizeMb} MB limit for your ${user.plan} plan.`
      ),
      { status: 413 }
    );
  }

  // 7. Generate R2 key & presigned URL (1 hour)
  const fileKey = generateFileKey(user.id, "uploads", body.fileName);

  let uploadUrl: string;
  try {
    uploadUrl = await getUploadPresignedUrl(fileKey, body.fileType, 3600);
  } catch (err) {
    console.error("[upload/presigned] R2 error:", err);
    return NextResponse.json(errorResponse("Failed to generate upload URL"), { status: 500 });
  }

  // 8. Create Project record
  const project = await prisma.project.create({
    data: {
      userId: user.id,
      sourceFileKey: fileKey,
      status: "UPLOADING",
    },
    select: { id: true },
  });

  return NextResponse.json(
    successResponse({ uploadUrl, projectId: project.id, fileKey }),
    { headers: rateLimitHeaders(rl) }
  );
}
