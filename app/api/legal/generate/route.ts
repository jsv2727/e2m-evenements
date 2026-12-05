import { NextResponse } from 'next/server';
import { anthropic, getBestModel, SYSTEM_PROMPTS } from '@/lib/anthropic';
import { db } from '@/lib/db';
import { getLegalEntity } from '@/lib/entities';
import { assertParties, entityErrorResponse, entityForDocument } from '@/lib/entity-guard';

const CONTRACT_TYPE_LABELS: Record<string, string> = {
  SERVICE: 'Contrat de services', VENUE: 'Contrat de location de salle',
  NDA: 'Accord de confidentialité (NDA)', CATERING: 'Contrat de services traiteur',
  AV: 'Contrat de services audiovisuels', EMPLOYMENT: 'Contrat d\'emploi',
  PARTNERSHIP: 'Accord de partenariat', AUTRE: 'Contrat général',
};

export async function POST(req: Request) {
  const body = await req.json();
  const { type, partyB, eventDescription, value, specificTerms } = body;
  const eventId: string | null = body.eventId || null;

  let legalEntity;
  let partyA: string;
  try {
    legalEntity = await entityForDocument(eventId, body.legalEntity);
    partyA = body.partyA || getLegalEntity(legalEntity).legalName;
    assertParties(legalEntity, { own: partyA, counterparty: partyB });
  } catch (error) {
    const res = entityErrorResponse(error);
    if (res) return res;
    throw error;
  }
  const entity = getLegalEntity(legalEntity);

  const model = await getBestModel();

  const prompt = `Génère un ${CONTRACT_TYPE_LABELS[type] || type} professionnel et complet selon le droit québécois avec les informations suivantes:

- Partie A: ${partyA} (nom légal exact, seule entité de notre côté : ne mentionne aucune autre compagnie comme partie, en particulier ${legalEntity === 'SEN' ? "jamais Événements 2M ; « Salons Expo Nature » est seulement un nom commercial d'usage, n'écris jamais « Salons Expo Nature inc. »" : 'jamais Salons Expo Nature ni 9150-4183 Québec inc.'})
- Partie B: ${partyB || 'À définir'}
- Valeur: ${value ? `${value} $ CAD` : 'À définir'}
- Contexte: ${eventDescription || 'Événement professionnel'}
${specificTerms ? `- Conditions particulières: ${specificTerms}` : ''}

Le contrat doit être:
1. Professionnel et juridiquement solide selon le Code civil du Québec
2. Inclure: objet, obligations des parties, paiement, responsabilités, résiliation, confidentialité, force majeure, juridiction (Québec)
3. Rédigé en français formel
4. Prêt à être signé (sections pour signatures)
5. Adapté à l'industrie événementielle québécoise

Génère UNIQUEMENT le contrat, sans commentaires avant ou après.`;

  try {
    const response = await anthropic.messages.create({
      model,
      max_tokens: 4096,
      system: SYSTEM_PROMPTS.legal,
      messages: [{ role: 'user', content: prompt }],
    });

    const content = response.content[0].type === 'text' ? response.content[0].text : '';

    const title = `${CONTRACT_TYPE_LABELS[type] || type}${partyB ? ` — ${partyB}` : ''}`;
    const contract = await db.contract.create({
      data: {
        title,
        content,
        type,
        status: 'DRAFT',
        legalEntity: entity.code,
        eventId,
        partyA,
        partyB,
        value: value ? parseFloat(value) : null,
      },
    });

    return NextResponse.json({ id: contract.id, content });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
