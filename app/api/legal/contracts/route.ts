import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { apiError } from '@/lib/api';
import { assertParties, entityErrorResponse, entityForDocument } from '@/lib/entity-guard';
import { getLegalEntity } from '@/lib/entities';

export async function GET() {
  const contracts = await db.contract.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      event: { select: { name: true } },
      supplier: { select: { name: true } },
    },
  });
  return NextResponse.json(contracts);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const eventId = body.eventId || null;
    const legalEntity = await entityForDocument(eventId, body.legalEntity);
    // Sans partie A précisée, le contrat est au nom de l'entité.
    const partyA = body.partyA || getLegalEntity(legalEntity).legalName;
    assertParties(legalEntity, { own: partyA, counterparty: body.partyB });
    const contract = await db.contract.create({
      data: {
        title: body.title,
        content: body.content || '',
        type: body.type || 'SERVICE',
        status: body.status || 'DRAFT',
        legalEntity,
        partyA,
        partyB: body.partyB,
        value: body.value,
        startDate: body.startDate ? new Date(body.startDate) : null,
        endDate: body.endDate ? new Date(body.endDate) : null,
        eventId,
        supplierId: body.supplierId || null,
        notes: body.notes,
      },
    });
    return NextResponse.json(contract);
  } catch (error) {
    return entityErrorResponse(error) ?? apiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const current = await db.contract.findUniqueOrThrow({ where: { id: body.id } });
    const eventId = body.eventId !== undefined ? body.eventId || null : current.eventId;
    const legalEntity = await entityForDocument(eventId, body.legalEntity ?? (eventId ? undefined : current.legalEntity));
    // Vérifie les parties seulement si elles ou l'entité changent (un simple
    // changement de statut reste possible ; l'écran signale les anciens conflits).
    if (['partyA', 'partyB', 'eventId', 'legalEntity'].some((k) => body[k] !== undefined)) {
      assertParties(legalEntity, {
        own: body.partyA !== undefined ? body.partyA : current.partyA,
        counterparty: body.partyB !== undefined ? body.partyB : current.partyB,
      });
    }
    const contract = await db.contract.update({
      where: { id: body.id },
      data: {
        legalEntity,
        ...(body.eventId !== undefined && { eventId }),
        ...(body.status && { status: body.status }),
        ...(body.title && { title: body.title }),
        ...(body.type && { type: body.type }),
        ...(body.partyA !== undefined && { partyA: body.partyA }),
        ...(body.partyB !== undefined && { partyB: body.partyB }),
        ...(body.value !== undefined && { value: body.value }),
        ...(body.startDate !== undefined && { startDate: body.startDate ? new Date(body.startDate) : null }),
        ...(body.endDate !== undefined && { endDate: body.endDate ? new Date(body.endDate) : null }),
        ...(body.signedDate && { signedDate: new Date(body.signedDate) }),
        ...(body.aiReview !== undefined && { aiReview: body.aiReview }),
        ...(body.riskScore !== undefined && { riskScore: body.riskScore }),
        ...(body.content !== undefined && { content: body.content }),
      },
    });
    return NextResponse.json(contract);
  } catch (error) {
    return entityErrorResponse(error) ?? apiError(error);
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  await db.contract.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
