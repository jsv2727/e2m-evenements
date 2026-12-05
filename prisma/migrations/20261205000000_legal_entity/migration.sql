-- Entité légale : Événements 2M ("E2M") ou Salons Expo Nature, 9150-4183 Québec inc. ("SEN")
ALTER TABLE "Event" ADD COLUMN "legalEntity" TEXT NOT NULL DEFAULT 'E2M';
ALTER TABLE "Contract" ADD COLUMN "legalEntity" TEXT NOT NULL DEFAULT 'E2M';
ALTER TABLE "Invoice" ADD COLUMN "legalEntity" TEXT NOT NULL DEFAULT 'E2M';

-- Les événements Expo Nature existants appartiennent à Salons Expo Nature.
UPDATE "Event" SET "legalEntity" = 'SEN' WHERE "name" ILIKE '%expo nature%';

-- Les contrats et factures liés à un événement prennent l'entité de l'événement.
UPDATE "Contract" c SET "legalEntity" = e."legalEntity" FROM "Event" e WHERE c."eventId" = e."id";
UPDATE "Invoice" i SET "legalEntity" = e."legalEntity" FROM "Event" e WHERE i."eventId" = e."id";
