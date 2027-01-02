/* A small display client for the existing shared CoinGecko feed. No provider
 * requests or keys in the browser; the report's own figures stay unchanged. */
(function () {
    'use strict';
    const box = document.querySelector('[data-report-quote]');
    if (!box || box.dataset.assetClass !== 'CRYPTO') return;
    const symbol = box.dataset.symbol;
    if (!/^[A-Z0-9][A-Z0-9.-]{0,24}$/.test(symbol)) return;
    const url = 'https://cryptoweeklies-5b82f-default-rtdb.firebaseio.com/live_prices_v1.json';
    const refreshMs = 5 * 60 * 1000;
    const staleMs = 45 * 60 * 1000;
    const label = box.querySelector('[data-quote-label]');
    const value = box.querySelector('[data-quote-value]');
    const meta = box.querySelector('[data-quote-meta]');
    if (!label || !value || !meta) return;
    let last = null;
    let pending = false;

    function money(number) {
        const decimals = number >= 10 ? 2 : Math.max(2, 3 - Math.floor(Math.log10(number)));
        return '$' + number.toLocaleString('en-US', {
            minimumFractionDigits: 0,
            maximumFractionDigits: Math.min(20, decimals)
        });
    }

    function render() {
        if (!last) return;
        const age = Math.max(0, Date.now() - last.stamp);
        const fresh = last.live && age <= staleMs;
        box.dataset.state = fresh ? 'live' : 'stale';
        label.textContent = fresh ? 'Spot price (USD)' : 'Last spot price (USD)';
        value.textContent = money(last.price);
        const credit = document.createElement('a');
        credit.href = 'https://www.coingecko.com';
        credit.textContent = 'CoinGecko';
        credit.target = '_blank';
        credit.rel = 'noopener';
        const time = document.createElement('time');
        time.dateTime = new Date(last.stamp).toISOString();
        time.title = 'Quote observed ' + new Date(last.stamp).toUTCString();
        const minutes = Math.floor(age / 60000);
        time.textContent = minutes < 1 ? 'just now' : minutes < 60 ? minutes + ' min ago'
            : age < 86400000 ? Math.floor(age / 3600000) + 'h ago'
            : Math.floor(age / 86400000) + 'd ago';
        meta.replaceChildren(credit, document.createTextNode(' · '), time);
    }

    async function refresh() {
        if (pending) return;
        pending = true;
        try {
            const response = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10000) });
            if (!response.ok) throw new Error('Quote feed unavailable');
            const payload = await response.json();
            const feed = payload && payload.crypto;
            const price = feed && feed.prices && feed.prices[symbol];
            const stamp = feed && typeof feed.as_of === 'string' ? Date.parse(feed.as_of) : NaN;
            if (feed && feed.source === 'coingecko' && typeof price === 'number'
                    && Number.isFinite(price) && price > 0 && Number.isFinite(stamp)
                    && stamp <= Date.now() + 5 * 60000 && (!last || stamp >= last.stamp)) {
                last = { price: price, stamp: stamp, live: feed.status === 'live' };
            }
        } catch (_) {
            // Keep a dated published fallback or age the last good spot quote.
            // A failed refresh must never promote a model value to "spot".
        } finally {
            pending = false;
            render();
        }
    }

    refresh();
    window.setInterval(function () {
        if (document.visibilityState === 'visible') refresh();
    }, refreshMs);
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') refresh();
    });
})();
