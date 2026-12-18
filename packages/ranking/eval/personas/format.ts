import type { Report } from './run.ts';

const percent = (v: number | null) => v === null ? '   —' : (100 * v).toFixed(1).padStart(5);
const diff = (v: number | null) => v === null ? '   —' : ((v > 0 ? '+' : '') + (100 * v).toFixed(1)).padStart(5);

export function format(r: Report): string {
  const all = r.segments[0]!;
  const lines = [
    r.warning,
    'Ranking ' + r.version + ' · ' + r.ordering + ' · ' + r.catalog + ' drinks · seed ' + r.seed,
    r.users + ' histories · ' + r.viewers + ' fully scored · groups of ' + r.groupSize +
      ' (' + r.extraPeers + ' additional peers in the last group)',
    all.rankings + ' distinct rankings · ' + all.comparisons + ' answers · ' + all.ties + ' ties · ' +
      all.repeats + ' repeat logs · ' + all.reranks + ' re-ranks · ' + all.customized + ' custom orders',
    'Placement agreement ' + percent(all.placementAgreement) + '% on ' + all.placementPairs + ' within-bucket pairs from ' +
      all.placementUsers + ' people',
    '',
    'Top five by scoring method                            Held-out drinks',
    'Method     Loved%  Disliked%  ≥1 Loved% Categories    Pairs%  Buckets%  Wins / losses vs engine (people, full cohorts)',
  ];
  for (const a of all.arms) {
    lines.push([a.arm.padEnd(10), percent(a.lovedAt5), percent(a.dislikedAt5).padStart(9),
      percent(a.hitAt5).padStart(10), (a.categoriesAt5?.toFixed(2) ?? '—').padStart(9),
      percent(a.pairAgreement).padStart(10), percent(a.bucketAccuracy).padStart(9),
      a.arm === 'engine' ? '    —' : '    ' + a.won + ' / ' + a.lost + ' people, ' +
        a.wonCohorts + ' / ' + a.lostCohorts + ' of ' + a.cohorts + ' cohorts'].join(' '));
  }
  lines.push('', 'Engine by initial taste and history · alternatives show change in Loved share (percentage points)',
    'Group          Users Viewers  Loved% Dislike%  Pairs% Uniform%  Max% ' + all.arms.slice(1).map(a => a.arm.padStart(8)).join(' '));
  for (const s of r.segments) {
    const [main, ...others] = s.arms;
    lines.push([s.key.padEnd(13), String(s.users).padStart(6), String(s.viewers).padStart(7),
      percent(main!.lovedAt5).padStart(7), percent(main!.dislikedAt5).padStart(8),
      percent(main!.pairAgreement).padStart(7), percent(s.uniformLoved).padStart(8), percent(s.possibleLoved),
      ...others.map(a => diff(a.deltaLovedVsEngine).padStart(8))].join(' '));
  }
  lines.push('', 'Cold start · same people and untried pairs');
  for (const p of r.coldStart) lines.push(p.rankings + ' rankings · ' + p.users + ' people · ' +
    p.pairs + ' pairs · agreement ' + percent(p.pairAgreement) + '%');
  lines.push('', 'Engine confidence and observed bucket agreement on untried drinks');
  for (const b of r.confidence) lines.push(b.band.padEnd(7) + ' ' + b.probes + ' predictions · mean confidence ' +
    (b.meanConfidence?.toFixed(2) ?? '—') + ' · agreement ' + percent(b.bucketAccuracy) + '%');
  lines.push('', 'After a taste change · updated vs frozen engine on the same eligible drinks');
  for (const d of r.adaptation) lines.push(d.newRankings + ' new rankings · ' + d.users + ' people · Loved ' +
    percent(d.updatedLovedAt5) + '% vs ' + percent(d.frozenLovedAt5) + '% (' + diff(d.delta) + ' pp)');
  lines.push('', r.trials.disliked + '/' + r.trials.users + ' simulated trials disliked',
    'Next day · same top-20 page, one trial per person');
  for (const [policy, p] of Object.entries(all.nextDay)) {
    lines.push(policy.padEnd(9) + 'repeat slots ' + percent(p.repeatShare) + '% · Loved ' + percent(p.lovedAt5) +
      '% · Disliked ' + percent(p.dislikedAt5) + '% · categories ' + p.categoriesAt5?.toFixed(2));
  }
  return lines.join('\n');
}
