import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { paginationSchema, successResponse, errorResponse } from "@/lib/validations";

export async function GET(request: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const query = paginationSchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams)
  );
  if (!query.success) {
    return NextResponse.json(errorResponse(query.error), { status: 400 });
  }

  const { page, limit } = query.data;
  const skip = (page - 1) * limit;

  const [projects, total] = await Promise.all([
    prisma.project.findMany({
      where: { userId: authUser.id },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      select: {
        id: true,
        title: true,
        status: true,
        progress: true,
        duration: true,
        language: true,
        sourceUrl: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { clips: true } },
      },
    }),
    prisma.project.count({ where: { userId: authUser.id } }),
  ]);

  return NextResponse.json(
    successResponse({ projects, total, page, limit })
  );
}
