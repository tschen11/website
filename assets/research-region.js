// Apply regional visibility only to elements marked as part of Control applications.
(() => {
  const items = Array.from(document.querySelectorAll('[data-control-applications]'));
  if (!items.length) return;
  // EU member states, not all European or Schengen countries.
  const eu = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));
  // Three calendar months from November 30, 2026, in Germany.
  const germanyOpensAt = Date.parse('2027-02-28T00:00:00+01:00');
  let generation = 0;
  let expiryTimer;

  function applyCountry(country) {
    const remaining = germanyOpensAt - Date.now();
    const hidden = country === 'DE' ? remaining > 0 : eu.has(country);
    items.forEach(item => { item.hidden = hidden; });

    if (country === 'DE' && hidden) {
      // Browsers accept timer delays up to a signed 32-bit integer.
      expiryTimer = setTimeout(() => applyCountry(country), Math.min(remaining, 2147483647));
    }
  }

  async function lookup(url, field) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store'
      });
      if (!response.ok) throw new Error('Country lookup failed');
      const data = await response.json();
      const country = data[field];
      if (data.success === false || typeof country !== 'string'
          || !/^[A-Z]{2}$/.test(country) || ['XX', 'ZZ'].includes(country)) {
        throw new Error('Country unavailable');
      }
      return country;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function update() {
    const current = ++generation;
    clearTimeout(expiryTimer);
    items.forEach(item => { item.hidden = true; });
    const providers = [
      ['https://api.country.is/', 'country'],
      ['https://ipwho.is/?fields=success,country_code', 'country_code']
    ];
    for (const [url, field] of providers) {
      try {
        const country = await lookup(url, field);
        if (current !== generation) return;
        applyCountry(country);
        return;
      } catch {
        // Try the independent fallback; keep the section hidden if both fail.
      }
    }
  }

  window.addEventListener('online', update);
  window.addEventListener('pageshow', event => { if (event.persisted) update(); });
  update();
})();
