import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { EntityConflictError, type LegalEntityCode, findEntityConflict, resolveDocumentEntity } from '@/lib/entities';

/** Entité d'un document, d'après l'événement lié (s'il existe) et l'entité demandée. */
export async function entityForDocument(eventId: string | null | undefined, requested: unknown): Promise<LegalEntityCode> {
  const event = eventId ? await db.event.findUnique({ where: { id: eventId }, select: { legalEntity: true } }) : null;
  if (eventId && !event) throw new EntityConflictError('Événement introuvable');
  return resolveDocumentEntity({ eventEntity: event?.legalEntity, requested });
}

/** Lève une erreur si les parties du document désignent la mauvaise entité. */
export function assertParties(entity: LegalEntityCode, parties: { own?: string | null; counterparty?: string | null }) {
  const conflict = findEntityConflict(entity, parties);
  if (conflict) throw new EntityConflictError(conflict);
}

/** Réponse 400 pour un conflit d'entité, ou null si l'erreur est d'un autre type. */
export function entityErrorResponse(error: unknown) {
  return error instanceof EntityConflictError ? NextResponse.json({ error: error.message }, { status: 400 }) : null;
}
