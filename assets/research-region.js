// Loaded in the head so the subject stays hidden during the country lookup.
(() => {
  const euCountries = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));
  const opensAt = Date.parse('2027-02-28T00:00:00+01:00');
  const classes = document.documentElement.classList;
  let generation = 0;
  let expiryTimer;

  function reveal() {
    clearTimeout(expiryTimer);
    classes.remove('hide-control-applications');
  }

  function scheduleExpiry() {
    const remaining = opensAt - Date.now();
    if (remaining <= 0) {
      ++generation;
      reveal();
      return;
    }
    // Browser timers support at most a signed 32-bit delay.
    expiryTimer = setTimeout(scheduleExpiry, Math.min(remaining, 2147483647));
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
    if (Date.now() >= opensAt) {
      reveal();
      return;
    }
    classes.add('hide-control-applications');
    scheduleExpiry();
    const providers = [
      ['https://api.country.is/', 'country'],
      ['https://ipwho.is/?fields=success,country_code', 'country_code']
    ];
    for (const [url, field] of providers) {
      if (current !== generation) return;
      try {
        const country = await lookup(url, field);
        if (current === generation && (!euCountries.has(country) || Date.now() >= opensAt)) reveal();
        return;
      } catch {
        // Try the fallback before treating the country as unknown.
      }
    }
    if (current === generation) reveal();
  }

  window.addEventListener('online', update);
  window.addEventListener('pageshow', event => { if (event.persisted) update(); });
  update();
})();
