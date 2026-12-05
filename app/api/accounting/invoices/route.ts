import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { apiError } from '@/lib/api';
import { assertParties, entityErrorResponse, entityForDocument } from '@/lib/entity-guard';

/** Notre côté d'une facture : l'émetteur si on la reçoit en paiement, le destinataire si on la paie. */
function partiesOf(type: string, issuer?: string | null, recipient?: string | null) {
  return type === 'PAYABLE' ? { own: recipient, counterparty: issuer } : { own: issuer, counterparty: recipient };
}

export async function GET() {
  const invoices = await db.invoice.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      event: { select: { name: true } },
      supplier: { select: { name: true } },
    },
  });
  return NextResponse.json(invoices);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const type = body.type || 'RECEIVABLE';
    const eventId = body.eventId || null;
    const legalEntity = await entityForDocument(eventId, body.legalEntity);
    assertParties(legalEntity, partiesOf(type, body.issuer, body.recipient));
    const invoice = await db.invoice.create({
      data: {
        number: body.number,
        issuer: body.issuer,
        recipient: body.recipient,
        amount: body.amount,
        tax: body.tax || 0,
        status: 'PENDING',
        type,
        legalEntity,
        dueDate: new Date(body.dueDate),
        items: body.items ? JSON.stringify(body.items) : '[]',
        notes: body.notes,
        eventId,
        supplierId: body.supplierId || null,
      },
    });
    return NextResponse.json(invoice);
  } catch (error) {
    return entityErrorResponse(error) ?? apiError(error);
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const current = await db.invoice.findUniqueOrThrow({ where: { id: body.id } });
    const eventId = body.eventId !== undefined ? body.eventId || null : current.eventId;
    const legalEntity = await entityForDocument(eventId, body.legalEntity ?? (eventId ? undefined : current.legalEntity));
    if (['issuer', 'recipient', 'type', 'eventId', 'legalEntity'].some((k) => body[k] !== undefined)) {
      assertParties(
        legalEntity,
        partiesOf(
          body.type || current.type,
          body.issuer !== undefined ? body.issuer : current.issuer,
          body.recipient !== undefined ? body.recipient : current.recipient,
        ),
      );
    }
    const invoice = await db.invoice.update({
      where: { id: body.id },
      data: {
        legalEntity,
        ...(body.status && { status: body.status }),
        ...(body.paidDate && { paidDate: new Date(body.paidDate) }),
        ...(body.number && { number: body.number }),
        ...(body.issuer !== undefined && { issuer: body.issuer }),
        ...(body.recipient !== undefined && { recipient: body.recipient }),
        ...(body.amount !== undefined && { amount: body.amount }),
        ...(body.tax !== undefined && { tax: body.tax }),
        ...(body.type && { type: body.type }),
        ...(body.dueDate && { dueDate: new Date(body.dueDate) }),
        ...(body.eventId !== undefined && { eventId }),
        ...(body.notes !== undefined && { notes: body.notes }),
      },
    });
    return NextResponse.json(invoice);
  } catch (error) {
    return entityErrorResponse(error) ?? apiError(error);
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  await db.invoice.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
