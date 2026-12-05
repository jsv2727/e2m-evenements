import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EntityConflictError,
  findEntityConflict,
  getLegalEntity,
  guessEntityFromEventName,
  mentionedEntities,
  resolveDocumentEntity,
} from './entities';

test('reconnaît chaque entité malgré accents et casse', () => {
  assert.deepEqual(mentionedEntities('Événements 2M Inc.'), ['E2M']);
  assert.deepEqual(mentionedEntities('EVENEMENTS 2M'), ['E2M']);
  assert.deepEqual(mentionedEntities('E2M'), ['E2M']);
  assert.deepEqual(mentionedEntities('9150-4183 Québec inc.'), ['SEN']);
  assert.deepEqual(mentionedEntities('Salons Expo Nature'), ['SEN']);
  assert.deepEqual(mentionedEntities('Traiteur Gourmet'), []);
  assert.deepEqual(mentionedEntities(null), []);
});

test('entité inconnue ou absente → Événements 2M par défaut', () => {
  assert.equal(getLegalEntity(undefined).code, 'E2M');
  assert.equal(getLegalEntity('XYZ').code, 'E2M');
  assert.equal(getLegalEntity('SEN').legalName, '9150-4183 Québec inc.');
  assert.equal(getLegalEntity('SEN').label, '9150-4183 Québec inc. (Salons Expo Nature)');
  assert.equal(getLegalEntity('SEN').neq, '1162686308');
});

test("suggestion d'entité d'après le nom de l'événement", () => {
  assert.equal(guessEntityFromEventName('Expo Nature Chicoutimi 2027'), 'SEN');
  assert.equal(guessEntityFromEventName('Festival Bateaux-Dragons Saguenay'), 'E2M');
});

test("l'entité de l'événement l'emporte sur le document", () => {
  assert.equal(resolveDocumentEntity({ eventEntity: 'SEN' }), 'SEN');
  assert.equal(resolveDocumentEntity({ eventEntity: 'SEN', requested: 'SEN' }), 'SEN');
  assert.throws(() => resolveDocumentEntity({ eventEntity: 'SEN', requested: 'E2M' }), EntityConflictError);
  assert.equal(resolveDocumentEntity({ requested: 'SEN' }), 'SEN');
  assert.equal(resolveDocumentEntity({}), 'E2M');
  assert.throws(() => resolveDocumentEntity({ requested: 'ACME' }), EntityConflictError);
});

test('jamais Événements 2M sur un document de Salons Expo Nature', () => {
  assert.match(findEntityConflict('SEN', { own: 'Événements 2M Inc.' })!, /Salons Expo Nature/);
  assert.match(findEntityConflict('SEN', { own: '9150-4183 Québec inc.', counterparty: 'Événements 2M' })!, /ne peut pas mentionner/);
  assert.equal(findEntityConflict('SEN', { own: '9150-4183 Québec inc. (Salons Expo Nature)', counterparty: 'UQAC' }), null);
});

test("notre partie d'un document E2M ne peut pas être Salons Expo Nature", () => {
  assert.notEqual(findEntityConflict('E2M', { own: 'Salons Expo Nature' }), null);
  assert.equal(findEntityConflict('E2M', { own: 'Événements 2M Inc.', counterparty: 'Ville de Saint-Félicien' }), null);
});

test('« Salons Expo Nature inc. » est refusé : ce nom légal n\'existe pas', () => {
  assert.match(findEntityConflict('SEN', { own: 'Salons Expo Nature inc.' })!, /9150-4183 Québec inc\./);
  assert.notEqual(findEntityConflict('SEN', { own: '9150-4183 Québec inc.', counterparty: 'Salon Expo Nature, Inc' }), null);
  assert.equal(findEntityConflict('SEN', { own: '9150-4183 Québec inc.' }), null);
});
