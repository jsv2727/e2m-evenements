import { LEGAL_ENTITIES, LEGAL_ENTITY_CODES, getLegalEntity } from '@/lib/entities';

const STYLES: Record<string, string> = {
  E2M: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  SEN: 'bg-[#00a859]/15 text-[#b9d343] border-[#00a859]/40',
};

/** Pastille de l'entité légale (Événements 2M ou Salons Expo Nature). */
export function EntityBadge({ code, full = false }: { code?: string | null; full?: boolean }) {
  const entity = getLegalEntity(code);
  return (
    <span
      title={entity.legalName}
      className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${STYLES[entity.code]}`}
    >
      {full ? entity.legalName : entity.shortName}
    </span>
  );
}

/** Options d'un <select> d'entité légale. */
export function EntityOptions() {
  return (
    <>
      {LEGAL_ENTITY_CODES.map((c) => (
        <option key={c} value={c}>
          {LEGAL_ENTITIES[c].shortName} — {LEGAL_ENTITIES[c].legalName}
        </option>
      ))}
    </>
  );
}
