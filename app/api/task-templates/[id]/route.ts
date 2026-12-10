import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { apiError } from '@/lib/api';
import { templateSchema } from '@/lib/calendar';
import { templateInclude } from '@/lib/task-service';

type Ctx = { params: Promise<{ id: string }> };

/** Remplace intégralement le modèle et ses étapes (transactionnel). */
export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    const { items, ...data } = templateSchema.parse(await req.json());
    const template = await db.$transaction(async (tx) => {
      await tx.taskTemplate.update({ where: { id }, data });
      await tx.taskTemplateItem.deleteMany({ where: { templateId: id } });
      await tx.taskTemplateItem.createMany({
        data: items.map((item, sortOrder) => ({ ...item, sortOrder, templateId: id })),
      });
      return tx.taskTemplate.findUniqueOrThrow({ where: { id }, include: templateInclude });
    });
    return NextResponse.json(template);
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  try {
    await db.taskTemplate.delete({ where: { id } });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return apiError(error);
  }
}
