// 41 · Pulse. Fixed sample rating histories share an end point across ranges.
const pulseRanges = [
  ['1W', 7, 'week'], ['1M', 30, 'month'], ['3M', 90, '3 months'], ['6M', 182, '6 months'], ['1Y', 365, 'year'],
];
const pulseDrinks = ['topo','diet','matcha','oat','orange'];
const pulseHistory = Object.fromEntries(pulseDrinks.map((id, i) => {
  const end = Number(bev(id).score);
  // Sample observations only, never the demo user's personal ranking.
  const month = [0, -.2, 0, -.3, -.2, -.5, -.4, -.6, -.4, -.35, -.5, -.3, -.45, -.7, -.65,
    -.9, -.95, -.7, -.8, -.65, -.9, -1, -.8, -1.2, -1, -.9, -.7, -.8, -1.1, -1, -1.2];
  const series = Array.from({length:366}, (_,day) => {
    const delta = Math.sin(day*(i+1)*.49)*.19 + Math.sin(day*1.32)*.16 + Math.sin(day*.09)*.22;
    if (!i && day < month.length) return end + month[day];
    const drift = [-.8,.47,-.42,-.5,.22][i] * Math.min(1,day/35);
    return Math.max(5.6, Math.min(9.9, end + drift + delta));
  });
  return [id, series.reverse()];
}));
// Sample longer windows at roughly three-day or weekly intervals. Both the
// main chart and the miniature charts include the exact first and last day.
function pulseOffsets(span) {
  const intervals = {90:30,182:26,365:52}[span] || span;
  return Array.from({length:intervals+1},(_,i) => Math.round(span*(intervals-i)/intervals));
}
function pulsePoints(id, offsets) {
  return offsets.map(daysAgo => pulseHistory[id].at(-daysAgo-1));
}
function pulseData(v) {
  const id = v.trend || 'topo';
  const [period, span, title] = pulseRanges.find(([p])=>p===v.period) || pulseRanges[1];
  const offsets = pulseOffsets(span);
  return {id, period, title, offsets, points:pulsePoints(id,offsets), cursor:v.cursor ?? offsets.length-1};
}
function pulseDate(offset, period) {
  return new Date(Date.UTC(2026,11,17-offset)).toLocaleDateString('en-US', {
    month:'short', day:'numeric', year:period === '1Y' ? 'numeric' : undefined, timeZone:'UTC',
  });
}
function pulseLine(points, small = false) {
  const low = Math.min(...points), scale = Math.max(.1,Math.max(...points)-low);
  const positions = points.map((value, i) => [5+i/(points.length-1)*350, 159 - 137*(value-low)/scale]);
  const line = positions.map(([x,y]) => x.toFixed(1)+','+y.toFixed(1)).join(' ');
  const path = `<polyline points="${line}" stroke="currentColor" stroke-width="${small ? 2 : 2.5}"
    stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" fill="none"/>`;
  return {positions,line,path};
}
function pulseReading({points, cursor, offsets, period, title}) {
  const date = pulseDate(offsets[cursor], period);
  const value = points[cursor].toFixed(1);
  const change = Math.round(Number(value)*10) - Math.round(points[0]*10);
  const delta = (change > 0 ? '+' : change < 0 ? '−' : '') + (Math.abs(change)/10).toFixed(1);
  return { value, delta, date, label: offsets[cursor] ? date : 'Past ' + title };
}
function pulseChart(data) {
  const { points, cursor, offsets, period } = data;
  const { positions, path, line } = pulseLine(points);
  const [x,y] = positions[cursor];
  const {value, delta, date, label} = pulseReading(data);
  return `<div class="pulse-value"><strong>${value}</strong><span>/ 10</span></div>
    <div class="pulse-change"><strong>${delta}</strong><span>${label}</span></div>
    <div class="pulse-plot">
      <svg viewBox="0 0 360 180" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="pulse-fade" x2="0" y2="1">
            <stop stop-color="currentColor" stop-opacity=".24"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path d="M5 29H355M5 89H355M5 150H355" stroke="currentColor" opacity=".2" stroke-dasharray="1 6"/>
        <polygon points="5,180 ${line} 355,180" fill="url(#pulse-fade)"/>
        ${path}
        <g class="pulse-marker" transform="translate(${x} 0)">
          <path d="M0 0V177" stroke="currentColor" opacity=".48" stroke-dasharray="3 4"/>
          <g transform="translate(0 ${y})" fill="currentColor"><circle r="12" opacity=".19"/><circle r="5.2"/></g>
        </g>
      </svg>
      <input type="range" data-input="pulse-cursor" min="0" max="${points.length-1}" value="${cursor}" aria-label="Community rating by date"
        aria-valuetext="${date}, ${value} out of ten">
    </div>
    <div class="pulse-dates"><span>${pulseDate(offsets[0],period)}</span><span>${pulseDate(0,period)}</span></div>`;
}
function showPulsePoint(input) {
  const v = view('pulse');
  v.cursor = input.valueAsNumber;
  const data = pulseData(v), {points, cursor} = data;
  const chart = input.closest('.pulse');
  const [x,y] = pulseLine(points).positions[cursor];
  const marker = chart.querySelector('.pulse-marker');
  marker.setAttribute('transform',`translate(${x} 0)`);
  marker.querySelector('g').setAttribute('transform',`translate(0 ${y})`);
  const {value,delta,date,label} = pulseReading(data);
  chart.querySelector('.pulse-value strong').textContent = value;
  chart.querySelector('.pulse-change strong').textContent = delta;
  chart.querySelector('.pulse-change span').textContent = label;
  input.setAttribute('aria-valuetext',`${date}, ${value} out of ten`);
}
function pulseRow(id, offsets) {
  const points = pulsePoints(id,offsets), rising = points.at(-1) >= points[0];
  const item = bev(id);
  return action('pulse-drink', `${everydayProduct(item)}
    <span><strong>${item.name}</strong><small>${item.category}</small></span>
    <svg aria-hidden="true" viewBox="0 0 360 180" preserveAspectRatio="none">${pulseLine(points,true).path}</svg>
    <b>${item.score}</b>`, 'Show trend for ' + item.name,
    `data-bev="${id}"`, 'pulse-row' + (rising ? '' : ' falling'));
}
function pulseHome(d) {
  const data = pulseData(view(d.id)), {id, points, offsets, period} = data;
  const post = appFriend(id);
  return `<section class="pulse ${points.at(-1)<points[0] ? 'falling' : ''}">
    <header>${appBrand()}<span>Community scores</span>${appMenu()}</header>
    <div class="pulse-header">
      ${action('detail', `${everydayProduct(bev(id))}<h1>${appLabel(id)}</h1>${icon('chevron')}`,
        'Open ' + appLabel(id), `data-bev="${id}"`)}
      ${appBookmark(id)}
    </div>
    ${pulseChart(data)}
    <div class="pulse-ranges" role="group" aria-label="Time range">
      ${pulseRanges.map(([key, ,title])=>action('pulse-period', key, 'Past ' + title,
        `data-choice="${key}" aria-pressed="${period === key}"`)).join('')}
    </div>
    <div class="pulse-context">
      ${action('person', `${portrait(post)}<span>${post.user.split(' ')[0]} rated it</span>`,
        'Open ' + post.user, `data-post="${post.id}"`)}
      ${drinkMark(post)}
      ${action('like', `${icon('heart')} ${post.likes+Number(state.likes.has(post.id))}`,
        'Like ' + post.user + '’s post', `data-post="${post.id}" aria-pressed="${state.likes.has(post.id)}"`,
        state.likes.has(post.id) ? 'is-on' : '')}
      ${appRank(id,'Rank','pulse-rank')}
    </div>
    <h2>Compare drinks</h2>
    ${pulseDrinks.filter(other=>other !== id).map(other=>pulseRow(other,offsets)).join('')}
  </section>`;
}
function pulseAction(name,button,v) {
  v.cursor = null;
  if (name === 'pulse-period') v.period = button.dataset.choice;
  else v.trend = button.dataset.bev;
  render({focus:name === 'pulse-drink' ? {direction:'pulse',selector:'.pulse-header [data-action=detail]'} : null});
  if (name === 'pulse-drink') root.querySelector('.live-device .pulse').parentElement.scrollTop = 0;
  appMotion('.live-device .pulse-plot svg',[{opacity:.45},{opacity:1}]);
}
