#!/usr/bin/env node
/**
 * Porte d'audit de securite pour le CI.
 * Echoue (code 1) si `npm audit` signale une vulnerabilite ELEVEE ou CRITIQUE
 * dont l'advisory n'est PAS dans la liste d'exceptions (.audit-allow.json).
 * But : bloquer toute NOUVELLE faille elevee reintroduite par une PR, tout en
 * tolerant les advisories transitives connues et documentees (en attente d'une
 * mise a niveau majeure). Les chaines transitives (via = nom de paquet) sont
 * resolues recursivement jusqu'aux advisories feuilles (GHSA).
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BLOCK = new Set(['high', 'critical']);

function loadAllow() {
  try {
    return JSON.parse(readFileSync(new URL('../.audit-allow.json', import.meta.url))).allow || {};
  } catch {
    return {};
  }
}

function runAudit() {
  try {
    return execSync('npm audit --omit=dev --json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    return e.stdout?.toString() || '';
  }
}

/** Collecte recursivement les identifiants GHSA d'un paquet, en suivant les via transitifs. */
function collectGhsas(pkg, vulns, seen = new Set()) {
  const ids = new Set();
  if (seen.has(pkg)) return ids;
  seen.add(pkg);
  const info = vulns[pkg];
  if (!info) return ids;
  for (const via of info.via || []) {
    if (typeof via === 'string') {
      for (const id of collectGhsas(via, vulns, seen)) ids.add(id);
    } else if (via && via.url) {
      const m = via.url.match(/GHSA-[a-z0-9-]+/i);
      if (m) ids.add(m[0]);
    }
  }
  return ids;
}

const allow = loadAllow();
const data = JSON.parse(runAudit() || '{}');
const vulns = data.vulnerabilities || {};
const offenders = [];

for (const [pkg, info] of Object.entries(vulns)) {
  if (!BLOCK.has(info.severity)) continue;
  const ghsas = collectGhsas(pkg, vulns);
  const notAllowed = [...ghsas].filter((id) => !(id in allow));
  if (ghsas.size === 0 || notAllowed.length > 0) {
    offenders.push({ pkg, severity: info.severity, ids: notAllowed.length ? notAllowed : ['(sans identifiant GHSA)'] });
  }
}

if (offenders.length === 0) {
  console.log("Porte d'audit : OK — aucune faille elevee/critique hors liste d'exceptions.");
  process.exit(0);
}

console.error("Porte d'audit : ECHEC — faille(s) elevee(s)/critique(s) NON listee(s) dans .audit-allow.json :");
for (const o of offenders) console.error(`  - ${o.severity.toUpperCase()} ${o.pkg} : ${o.ids.join(', ')}`);
console.error("\nCorrigez la dependance, ou (si le correctif exige une maj majeure) ajoutez l'advisory a .audit-allow.json avec une raison.");
process.exit(1);
