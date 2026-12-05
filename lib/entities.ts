/**
 * Entités légales.
 *
 * Événements 2M et Salons Expo Nature (9150-4183 Québec inc.) sont deux
 * compagnies distinctes. Chaque événement appartient à une seule d'entre
 * elles, et tout document (contrat, facture) lié à cet événement doit
 * porter le nom de cette entité, jamais celui de l'autre.
 */

export const LEGAL_ENTITY_CODES = ['E2M', 'SEN'] as const;
export type LegalEntityCode = (typeof LEGAL_ENTITY_CODES)[number];

export type LegalEntity = {
  code: LegalEntityCode;
  /** Nom court affiché dans l'application. */
  shortName: string;
  /** Nom légal exact, inscrit comme partie sur les contrats et factures. */
  legalName: string;
  /** Libellé d'affichage complet dans l'application. */
  label: string;
  /** Numéro d'entreprise du Québec, s'il est vérifié. */
  neq?: string;
  /** Motifs (texte normalisé, sans accents, en minuscules) qui désignent cette entité. */
  patterns: RegExp[];
};

export const LEGAL_ENTITIES: Record<LegalEntityCode, LegalEntity> = {
  E2M: {
    code: 'E2M',
    shortName: 'Événements 2M',
    legalName: 'Événements 2M Inc.',
    label: 'Événements 2M Inc.',
    patterns: [/\bevenements\s*2\s*m\b/, /\be2m\b/],
  },
  SEN: {
    code: 'SEN',
    shortName: 'Salons Expo Nature',
    // Registre des entreprises du Québec (consulté le 5 déc. 2026) : seul nom en
    // vigueur « 9150-4183 QUÉBEC INC. », NEQ 1162686308. « Salons Expo Nature »
    // n'y est pas déclaré : nom commercial d'usage, jamais suivi de « inc. ».
    legalName: '9150-4183 Québec inc.',
    label: '9150-4183 Québec inc. (Salons Expo Nature)',
    neq: '1162686308',
    patterns: [/\bexpo\s*nature\b/, /\b9150\s*-?\s*4183\b/],
  },
};

export const DEFAULT_LEGAL_ENTITY: LegalEntityCode = 'E2M';

export function isLegalEntityCode(value: unknown): value is LegalEntityCode {
  return typeof value === 'string' && (LEGAL_ENTITY_CODES as readonly string[]).includes(value);
}

export function getLegalEntity(code: string | null | undefined): LegalEntity {
  return LEGAL_ENTITIES[isLegalEntityCode(code) ? code : DEFAULT_LEGAL_ENTITY];
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Entité désignée par un texte libre (nom d'une partie), ou null. */
export function mentionedEntities(text: string | null | undefined): LegalEntityCode[] {
  if (!text) return [];
  const n = normalize(text);
  return LEGAL_ENTITY_CODES.filter((code) => LEGAL_ENTITIES[code].patterns.some((p) => p.test(n)));
}

/** Entité suggérée pour un nouvel événement, d'après son nom. */
export function guessEntityFromEventName(name: string | null | undefined): LegalEntityCode {
  return mentionedEntities(name).includes('SEN') ? 'SEN' : DEFAULT_LEGAL_ENTITY;
}

export class EntityConflictError extends Error {}

/**
 * Entité d'un document. Si le document est lié à un événement, c'est
 * l'entité de l'événement qui s'applique ; une entité demandée différente
 * est refusée.
 */
export function resolveDocumentEntity(opts: {
  eventEntity?: string | null;
  requested?: unknown;
}): LegalEntityCode {
  const { eventEntity, requested } = opts;
  if (requested !== undefined && requested !== null && requested !== '' && !isLegalEntityCode(requested)) {
    throw new EntityConflictError(`Entité inconnue : ${String(requested)}`);
  }
  if (eventEntity) {
    const eventCode = getLegalEntity(eventEntity).code;
    if (isLegalEntityCode(requested) && requested !== eventCode) {
      throw new EntityConflictError(
        `Cet événement appartient à ${LEGAL_ENTITIES[eventCode].shortName} : le document ne peut pas être au nom de ${LEGAL_ENTITIES[requested].shortName}.`,
      );
    }
    return eventCode;
  }
  return isLegalEntityCode(requested) ? requested : DEFAULT_LEGAL_ENTITY;
}

/**
 * Vérifie les parties d'un document.
 * - `own` : notre côté (partie A d'un contrat, émetteur d'une facture à recevoir,
 *   destinataire d'une facture à payer). Il ne doit pas désigner l'autre entité.
 * - `counterparty` : l'autre côté. Un document de Salons Expo Nature ne doit
 *   mentionner Événements 2M nulle part.
 * Retourne un message d'erreur, ou null si tout est conforme.
 */
export function findEntityConflict(
  entity: LegalEntityCode,
  parties: { own?: string | null; counterparty?: string | null },
): string | null {
  const self = LEGAL_ENTITIES[entity];
  const others = LEGAL_ENTITY_CODES.filter((c) => c !== entity);
  if ([parties.own, parties.counterparty].some((t) => t && /\bsalons?\s*expo\s*nature\s*,?\s*inc\b/.test(normalize(t)))) {
    return `« Salons Expo Nature inc. » n'existe pas : le nom légal est « ${LEGAL_ENTITIES.SEN.legalName} ».`;
  }
  const ownForeign = mentionedEntities(parties.own).find((c) => others.includes(c));
  if (ownForeign) {
    return `Ce document appartient à ${self.shortName} : notre partie doit être « ${self.legalName} », pas ${LEGAL_ENTITIES[ownForeign].shortName}.`;
  }
  if (entity === 'SEN' && mentionedEntities(parties.counterparty).includes('E2M')) {
    return `Un document de ${self.shortName} ne peut pas mentionner ${LEGAL_ENTITIES.E2M.shortName}.`;
  }
  return null;
}
