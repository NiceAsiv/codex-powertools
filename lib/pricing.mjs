// MIT WhiteBr1ck and contributors. See LICENSE-agy.
export function modelKey(label) { return String(label||'').toLowerCase().replace(/\([^)]*\)/g,'').trim().replace(/\s+/g,'-').replace(/(claude-(?:opus|sonnet|haiku)-\d+)\.(\d+)/,'$1-$2'); }
function pricingKey(request) {
  const raw = String(request?.model || '').trim();
  if (/orchestrator/i.test(raw)) {
    if (request?.role === 'execution' && /^orchestrator\b/i.test(raw)) return 'gemini-4-hydrogen';
    const claude = raw.match(/claude[\s-]*(opus|sonnet|haiku)[\s-]*(\d+)[.-](\d+)/i);
    if (claude) return `claude-${claude[1].toLowerCase()}-${claude[2]}-${claude[3]}`;
    const gFlash = raw.match(/gemini[\s-]*(\d+(?:\.\d+)?)[\s-]*flash/i);
    if (gFlash) return `gemini-${gFlash[1]}-flash`;
    if (/helium/i.test(raw)) return 'gemini-helium';
    if (/hydrogen/i.test(raw)) return 'gemini-4-hydrogen';
    if (/neon/i.test(raw)) return 'gemini-4-neon';
    if (/argon/i.test(raw)) return 'gemini-4-argon';
    if (/carbon/i.test(raw)) return 'gemini-4-carbon';
    if (request?.role === 'execution') return 'gemini-4-hydrogen';
    return 'gemini-4-carbon';
  }
  return modelKey(raw);
}
export function resolveRate(rate, { pricingMode = 'promo', date } = {}) {
  if (!rate) return null;
  const day = date || new Date().toISOString().slice(0, 10);
  const hasScheduled = Boolean(rate.until && rate.next);
  const standard = hasScheduled ? rate.next : rate;
  const promoActive = Boolean(hasScheduled && day < rate.until);
  const active = pricingMode === 'standard' ? standard : (hasScheduled && day >= rate.until ? rate.next : rate);
  return { active, standard, promo: hasScheduled ? rate : null, hasScheduled, promoActive, until: rate.until || null };
}
function findRateByKey(key, rates) {
  let rate = rates.find(candidate => key === candidate.model);
  if (!rate) {
    for (const candidate of rates) {
      if (key.startsWith(`${candidate.model}-`) && (!rate || candidate.model.length > rate.model.length)) {
        rate = candidate;
      }
    }
  }
  return rate || null;
}
function resolveActiveRate(request, rates, options = {}) {
  if (!request || !Array.isArray(rates) || !rates.length) return null;
  const key = pricingKey(request);
  let rate = findRateByKey(key, rates);
  if (!rate) {
    if (/^gemini-4-[a-z]/.test(key)) {
      rate = findRateByKey(`gemini-${key.slice('gemini-4-'.length)}`, rates);
    } else if (/^gemini-(?!\d)[a-z]/.test(key)) {
      rate = findRateByKey(`gemini-4-${key.slice('gemini-'.length)}`, rates);
    }
  }
  if (!rate) return null;
  const date = request.timestampMs ? new Date(request.timestampMs).toISOString().slice(0, 10) : options?.date;
  const pricingMode = options?.pricingMode === 'standard' ? 'standard' : 'promo';
  return resolveRate(rate, { pricingMode, date })?.active || null;
}
export function estimateCost(request, rates, options = {}) {
  const active = resolveActiveRate(request, rates, options);
  if (!active) return null;
  const finiteTokens = value => Number.isFinite(value) ? value : 0;
  const cost = (
    finiteTokens(request.inputTokens) * active.input +
    finiteTokens(request.cacheReadTokens) * active.cache +
    finiteTokens(request.outputTokens) * active.output
  ) / 1e6;
  return Number.isFinite(cost) ? cost : null;
}
