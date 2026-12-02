'use client';

import { compareWithAgent } from '@kle/shared/fees';
import { formatMoney } from '@kle/shared/money';
import { PACK_CATEGORY_LABELS, PACKS, type PackCategory, type PackTier } from '@kle/shared/packs';
import { useState } from 'react';

/** Loyers types, avec la catégorie de logement qui va avec. */
const PRESETS: Array<[number, PackCategory]> = [
  [30_000, 'chambre'],
  [75_000, 'studio'],
  [150_000, 'appartement'],
  [400_000, 'appartement'],
];
const CATEGORIES: PackCategory[] = ['chambre', 'studio', 'appartement'];
const TIERS: PackTier[] = ['essentiel', 'confort', 'premium'];

/** Comparatif affiché sous le loyer : agent (un mois + visites) contre Lodiba (le pack seul). */
export function Comparator() {
  const [rent, setRent] = useState(150_000);
  const [category, setCategory] = useState<PackCategory>('appartement');
  const [tier, setTier] = useState<PackTier>('confort');
  const c = compareWithAgent(rent, category, tier);

  return (
    <div className="rounded-[var(--radius-card)] bg-white p-5 shadow-sm ring-1 ring-line sm:p-7">
      <label className="block text-sm font-semibold" htmlFor="rent">
        Loyer mensuel du logement
      </label>
      <div className="mt-2 flex items-center gap-2">
        <input
          id="rent"
          type="range"
          min={20_000}
          max={500_000}
          step={5_000}
          value={rent}
          onChange={(e) => setRent(Number(e.target.value))}
          className="w-full accent-brand"
        />
        <span className="w-32 shrink-0 text-right font-bold tabular-nums">{formatMoney(rent)}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map(([p, cat]) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              setRent(p);
              setCategory(cat);
            }}
            className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${rent === p ? 'bg-ink text-white ring-ink' : 'bg-paper ring-line'}`}
          >
            {formatMoney(p)}
          </button>
        ))}
      </div>
      <div className="mt-4 flex gap-2 text-xs">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`flex-1 rounded-xl px-2 py-2 font-semibold ring-1 ${category === cat ? 'bg-ink text-white ring-ink' : 'ring-line'}`}
          >
            {PACK_CATEGORY_LABELS[cat].replace(' et maisons', '')}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2 text-xs">
        {TIERS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTier(t)}
            className={`flex-1 rounded-xl px-2 py-2 font-semibold ring-1 ${tier === t ? 'bg-brand-soft text-brand-dark ring-brand' : 'ring-line'}`}
          >
            Pack {PACKS[t].label}
          </button>
        ))}
      </div>

      <dl className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-paper p-4">
          <dt className="text-sm font-semibold text-muted">Avec un agent</dt>
          <dd className="mt-1 text-2xl font-extrabold tabular-nums">{formatMoney(c.agentCommission)}</dd>
          <dd className="text-sm text-muted">+ frais de visite à chaque logement</dd>
        </div>
        <div className="rounded-2xl bg-brand p-4 text-white">
          <dt className="text-sm font-semibold text-white/80">Avec Lodiba</dt>
          <dd className="mt-1 text-2xl font-extrabold tabular-nums">{formatMoney(c.kleTotal)}</dd>
          <dd className="text-sm text-white/80">ton pack pour 30 jours, et rien d’autre</dd>
        </div>
      </dl>
      {c.savings > 0 && (
        <p className="mt-4 text-center text-sm font-semibold text-brand-dark">
          Tu gardes {formatMoney(c.savings)} dans ta poche, et zéro frais de visite.
        </p>
      )}
    </div>
  );
}
