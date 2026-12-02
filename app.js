/* Token Health Check — Superteam Long Tail hackathon, Consumer Apps track.
 *
 * Data sources (live only, no mock data, no API key in this file):
 *  - CoinGecko public API v3: https://api.coingecko.com/api/v3
 *    (works without a key. An optional CoinGecko API key can be typed
 *    into the box on the page — it is stored ONLY in that visitor's
 *    browser (localStorage) and sent as a request header, never written
 *    into this code or the repo, so it stays private.)
 *  - Solana public JSON-RPC: https://api.mainnet-beta.solana.com
 *    (read-only getBalance / getTokenAccountsByOwner. No transaction is
 *    ever sent, and nothing is ever signed.)
 *
 * If CoinGecko is unreachable or rate-limits us, the app shows an honest
 * error and no numbers — it never invents prices.
 */
'use strict';

var CG_BASE = 'https://api.coingecko.com/api/v3';
var RPC_URL = 'https://api.mainnet-beta.solana.com';
var TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
var TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFUWcFbzB4UqA1pF4u1';

/* Popular tokens: CoinGecko id + Solana mint. SOL is native (no mint).
 * Mints verified against CoinGecko /coins/list?include_platform=true
 * on 2026-12-01. JUP uses id "jupiter-exchange-solana" — the plain
 * "jupiter" id is a different, tiny token. */
var POPULAR = [
  { id: 'solana', symbol: 'SOL', label: 'SOL', mint: null },
  { id: 'usd-coin', symbol: 'USDC', label: 'USDC', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' },
  { id: 'jupiter-exchange-solana', symbol: 'JUP', label: 'JUP', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { id: 'bonk', symbol: 'BONK', label: 'BONK', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { id: 'dogwifcoin', symbol: 'WIF', label: 'WIF', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
  { id: 'pyth-network', symbol: 'PYTH', label: 'PYTH', mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3' },
  { id: 'raydium', symbol: 'RAY', label: 'RAY', mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R' },
  { id: 'jito-governance-token', symbol: 'JTO', label: 'JTO', mint: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL' }
];

var coinListCache = null;      // /coins/list?include_platform=true, fetched once
var walletAddress = null;      // connected Solana address, or null
var currentToken = null;       // { market, mint, onSolana } for the shown token

/* Optional CoinGecko API key, stored ONLY in this browser's localStorage
 * (key 'thc-cg-api-key'). It is never in this code or the repo. A key
 * raises CoinGecko's rate limit (Analyst plan keys are demo keys, sent
 * as x-cg-demo-api-key). */
var cgApiKey = '';
try { cgApiKey = localStorage.getItem('thc-cg-api-key') || ''; } catch (e) { /* private mode */ }

var $ = function (id) { return document.getElementById(id); };

/* ---------- formatting ---------- */

function fmtPrice(p) {
  if (p === null || p === undefined || isNaN(p)) return '—';
  if (p >= 1000) return '$' + p.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (p >= 1) return '$' + p.toFixed(2);
  if (p >= 0.01) return '$' + p.toFixed(4);
  return '$' + p.toPrecision(3);
}

function fmtCompact(n) {
  if (n === null || n === undefined || isNaN(n)) return '—';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + n.toFixed(2);
}

function fmtSupply(n) {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

function fmtPct(n) {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
}

function fmtTime(iso) {
  if (!iso) return '—';
  var d = new Date(iso);
  return isNaN(d) ? '—' : d.toLocaleString();
}

function shortAddr(a) {
  return a ? a.slice(0, 4) + '…' + a.slice(-4) : '';
}

/* ---------- status / errors ---------- */

function showStatus(msg, kind) {
  var box = $('statusBox');
  box.hidden = false;
  box.className = 'status-box ' + (kind || '');
  box.textContent = msg;
}

function hideStatus() { $('statusBox').hidden = true; }

function cgErrorMessage(err) {
  var msg = String((err && err.message) || err || '');
  if (/429/.test(msg)) {
    return 'CoinGecko is rate-limiting requests right now (free public API). ' +
      'Wait about a minute and try again — or paste your CoinGecko API key in the box below ' +
      'and the app will use your higher limit. No data is shown because no live data was returned.';
  }
  if (/network|fetch|failed/i.test(msg)) {
    return 'Could not reach the CoinGecko API. Check your connection and try again. No data is shown because no live data was returned.';
  }
  return msg;
}

/* ---------- CoinGecko ---------- */

/* One CoinGecko request. On a 429 (rate limit) it waits and retries
 * twice (about 8s, then about 25s — or the Retry-After the server asks
 * for), so a short burst of searches does not fail straight away. */
function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

function cgFetch(path, attempt) {
  attempt = attempt || 0;
  var headers = { Accept: 'application/json' };
  if (cgApiKey) headers['x-cg-demo-api-key'] = cgApiKey;
  return fetch(CG_BASE + path, { headers: headers })
    .then(function (res) {
      if (res.status === 429 && attempt < 2) {
        var wait = 8000;
        var retryAfter = res.headers && res.headers.get ? res.headers.get('Retry-After') : null;
        if (retryAfter && !isNaN(Number(retryAfter))) wait = Math.min(Number(retryAfter) * 1000, 60000);
        else if (attempt === 1) wait = 25000;
        return sleep(wait).then(function () { return cgFetch(path, attempt + 1); });
      }
      if (!res.ok) throw new Error('CoinGecko HTTP ' + res.status + ' on ' + path);
      return res.json();
    });
}

/* ---------- API key box (browser only, never in the repo) ---------- */

function updateKeyStatus() {
  var el = $('apiKeyStatus');
  if (!el) return;
  el.textContent = cgApiKey
    ? 'Key saved in this browser only (ending …' + cgApiKey.slice(-4) + '). It is never sent to our server or saved in the repo — remove it any time with the Remove button.'
    : 'No key saved. The app works without one, but the free public API is rate-limited, so busy moments can show the error above.';
}

function saveApiKey() {
  var input = $('apiKeyInput');
  var key = input.value.trim();
  if (!key) { $('apiKeyStatus').textContent = 'Paste your CoinGecko API key first.'; return; }
  cgApiKey = key;
  try { localStorage.setItem('thc-cg-api-key', key); } catch (e) { /* private mode */ }
  input.value = '';
  coinListCache = null; // re-fetch under the key's higher limit
  updateKeyStatus();
  showStatus('API key saved in this browser. Try your token again — it now uses your higher CoinGecko limit.', '');
}

function clearApiKey() {
  cgApiKey = '';
  try { localStorage.removeItem('thc-cg-api-key'); } catch (e) { /* private mode */ }
  coinListCache = null;
  updateKeyStatus();
  showStatus('API key removed from this browser. The app is back on the free public API.', '');
}

function getCoinList() {
  if (coinListCache) return Promise.resolve(coinListCache);
  return cgFetch('/coins/list?include_platform=true').then(function (list) {
    coinListCache = list;
    return list;
  });
}

function findInList(list, id) {
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}

/* Resolve a user query to a CoinGecko id + Solana mint (if any).
 * - A 32–44 char base58 string is treated as a mint address and looked
 *   up in the coin list (onchain endpoints need an API key, so we do
 *   not use them).
 * - Otherwise /search is used; an exact symbol match wins, else the
 *   best-ranked result. */
function resolveToken(query) {
  var q = query.trim();
  var isAddress = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q);
  if (isAddress) {
    return getCoinList().then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var platforms = list[i].platforms || {};
        if (platforms.solana === q) {
          return { id: list[i].id, mint: q, onSolana: true };
        }
      }
      throw new Error('No CoinGecko-listed token has that Solana mint address. ' +
        'Check the address and try again.');
    });
  }
  return cgFetch('/search?query=' + encodeURIComponent(q)).then(function (data) {
    var coins = (data && data.coins) || [];
    if (!coins.length) throw new Error('No token found for "' + q + '". Try a name, symbol or mint address.');
    var exact = null;
    for (var i = 0; i < coins.length; i++) {
      if (String(coins[i].symbol || '').toLowerCase() === q.toLowerCase()) { exact = coins[i]; break; }
    }
    var pick = exact || coins[0];
    return getCoinList().then(function (list) {
      var entry = findInList(list, pick.id);
      var mint = entry && entry.platforms ? (entry.platforms.solana || null) : null;
      return { id: pick.id, mint: mint, onSolana: !!mint || pick.id === 'solana' };
    });
  });
}

function fetchMarket(id) {
  return cgFetch('/coins/markets?vs_currency=usd&ids=' + encodeURIComponent(id) +
    '&price_change_percentage=24h,7d&sparkline=false').then(function (rows) {
    if (!rows || !rows.length) throw new Error('CoinGecko returned no market data for this token.');
    return rows[0];
  });
}

function fetchChart(id) {
  return cgFetch('/coins/' + encodeURIComponent(id) + '/market_chart?vs_currency=usd&days=7')
    .then(function (data) { return (data && data.prices) || []; })
    .catch(function () { return []; }); // chart is nice-to-have; market data is the core
}

/* ---------- health score (0–100, six checks) ---------- */
/* Documented in README.md. Each check returns { name, note, points, max }. */
function computeChecks(m) {
  var checks = [];
  var mcap = m.market_cap || 0;
  var vol = m.total_volume || 0;
  var change24 = Math.abs(m.price_change_percentage_24h || 0);
  var change7d = Math.abs(m.price_change_percentage_7d_in_currency || 0);
  var circ = m.circulating_supply, total = m.total_supply;
  var ratio = (circ && total && total > 0) ? circ / total : null;
  var ath = m.ath, price = m.current_price || 0;
  var drawdown = (ath && ath > 0) ? (1 - price / ath) * 100 : null;

  // 1. Size — 20 pts
  var p1 = mcap >= 1e9 ? 20 : mcap >= 1e8 ? 16 : mcap >= 1e7 ? 12 : mcap >= 1e6 ? 8 : 4;
  checks.push({ name: 'Size', note: 'Market cap ' + fmtCompact(mcap), points: p1, max: 20 });

  // 2. Trading activity — 20 pts (24h volume as % of market cap)
  var volRatio = mcap > 0 ? vol / mcap : 0;
  var p2 = volRatio >= 0.10 ? 20 : volRatio >= 0.05 ? 16 : volRatio >= 0.02 ? 12 : volRatio >= 0.005 ? 8 : 4;
  checks.push({ name: 'Trading activity', note: '24h volume is ' + (volRatio * 100).toFixed(1) + '% of market cap', points: p2, max: 20 });

  // 3. Stability — 15 pts (24h move)
  var p3 = change24 <= 5 ? 15 : change24 <= 10 ? 12 : change24 <= 20 ? 8 : 4;
  checks.push({ name: 'Stability', note: '24h move ' + fmtPct(m.price_change_percentage_24h), points: p3, max: 15 });

  // 4. Supply unlocked — 15 pts (circulating / total)
  var p4, note4;
  if (ratio === null) { p4 = 8; note4 = 'No supply data published'; }
  else {
    p4 = ratio >= 0.9 ? 15 : ratio >= 0.7 ? 12 : ratio >= 0.5 ? 8 : 4;
    note4 = (ratio * 100).toFixed(0) + '% of total supply is circulating';
  }
  checks.push({ name: 'Supply unlocked', note: note4, points: p4, max: 15 });

  // 5. 7-day steadiness — 15 pts
  var p5 = change7d <= 10 ? 15 : change7d <= 25 ? 12 : change7d <= 50 ? 8 : 4;
  checks.push({ name: '7-day steadiness', note: '7d move ' + fmtPct(m.price_change_percentage_7d_in_currency), points: p5, max: 15 });

  // 6. Distance from peak — 15 pts
  var p6, note6;
  if (drawdown === null) { p6 = 8; note6 = 'No all-time-high data'; }
  else {
    // A token 95%+ below its peak gets 0 here, however strong its
    // volume is — otherwise memecoins in a good week score "Healthy".
    p6 = drawdown <= 20 ? 15 : drawdown <= 50 ? 12 : drawdown <= 80 ? 8 : drawdown <= 95 ? 4 : 0;
    note6 = drawdown.toFixed(0) + '% below its all-time high of ' + fmtPrice(ath);
  }
  checks.push({ name: 'Distance from peak', note: note6, points: p6, max: 15 });

  return checks;
}

function verdictFor(score) {
  if (score >= 70) return { label: 'Healthy', cls: 'healthy', note: 'Looks solid on the live numbers right now. Still do your own research — a score is not a guarantee.' };
  if (score >= 40) return { label: 'Caution', cls: 'caution', note: 'Mixed signals. Some checks are weak — read the breakdown below before deciding anything.' };
  return { label: 'Risky', cls: 'risky', note: 'Several checks are weak. Be extra careful — small, quiet or very volatile tokens can be hard to sell.' };
}

/* ---------- rendering ---------- */

function renderToken(market, token, chartPrices) {
  var m = market;
  var checks = computeChecks(m);
  var score = 0;
  checks.forEach(function (c) { score += c.points; });
  var verdict = verdictFor(score);

  $('result').hidden = false;
  $('tokenName').textContent = m.name || '—';
  $('tokenSymbol').textContent = (m.symbol || '').toUpperCase();
  $('tokenRank').textContent = m.market_cap_rank || '—';
  $('tokenUpdated').textContent = 'Updated ' + fmtTime(m.last_updated);
  var img = $('tokenImg');
  if (m.image) { img.src = m.image; img.hidden = false; img.alt = m.name + ' logo'; } else { img.hidden = true; }
  $('tokenPrice').textContent = fmtPrice(m.current_price);
  var ch = $('tokenChange24');
  ch.textContent = fmtPct(m.price_change_percentage_24h) + ' (24h)';
  ch.className = 'change ' + ((m.price_change_percentage_24h || 0) >= 0 ? 'up' : 'down');

  var ring = $('scoreRing');
  ring.className = 'score-ring ' + verdict.cls;
  $('scoreValue').textContent = score;
  var vEl = $('verdict');
  vEl.textContent = verdict.label;
  vEl.className = 'verdict ' + verdict.cls;
  $('verdictNote').textContent = verdict.note;

  $('statMcap').textContent = fmtCompact(m.market_cap);
  $('statVolume').textContent = fmtCompact(m.total_volume);
  $('statFdv').textContent = fmtCompact(m.fully_diluted_valuation);
  $('statSupply').textContent = fmtSupply(m.circulating_supply) + ' ' + (m.symbol || '').toUpperCase();
  $('statChange24').textContent = fmtPct(m.price_change_percentage_24h);
  $('statChange7d').textContent = fmtPct(m.price_change_percentage_7d_in_currency);

  var list = $('checksList');
  list.innerHTML = '';
  checks.forEach(function (c) {
    var li = document.createElement('li');
    var left = document.createElement('div');
    var name = document.createElement('span');
    name.className = 'check-name';
    name.textContent = c.name;
    var note = document.createElement('span');
    note.className = 'check-note';
    note.textContent = c.note;
    left.appendChild(name);
    left.appendChild(note);
    var pts = document.createElement('span');
    pts.className = 'check-points';
    pts.textContent = c.points + ' / ' + c.max;
    li.appendChild(left);
    li.appendChild(pts);
    list.appendChild(li);
  });

  if (!token.onSolana) {
    var noteP = document.createElement('p');
    noteP.className = 'fine';
    noteP.textContent = 'Note: CoinGecko does not list this token on Solana. The numbers above are still live CoinGecko data, but the wallet holding check below cannot apply.';
    list.appendChild(noteP);
  }

  drawChart(chartPrices);
  currentToken = { market: m, mint: token.mint, onSolana: token.onSolana };
  refreshHolding();
}

function drawChart(prices) {
  var canvas = $('chart');
  var ctx = canvas.getContext('2d');
  var W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  if (!prices || prices.length < 2) {
    ctx.fillStyle = '#a7adc7';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('7-day chart unavailable — market data above is still live.', 16, H / 2);
    return;
  }
  // Downsample to at most 90 points so the line stays clean.
  var step = Math.max(1, Math.floor(prices.length / 90));
  var pts = [];
  for (var i = 0; i < prices.length; i += step) pts.push(prices[i][1]);
  pts.push(prices[prices.length - 1][1]);
  var min = Math.min.apply(null, pts), max = Math.max.apply(null, pts);
  var pad = (max - min) * 0.1 || 1;
  min -= pad; max += pad;
  var x = function (i) { return 12 + (i / (pts.length - 1)) * (W - 24); };
  var y = function (v) { return H - 14 - ((v - min) / (max - min)) * (H - 28); };
  ctx.beginPath();
  pts.forEach(function (v, i) { i === 0 ? ctx.moveTo(x(i), y(v)) : ctx.lineTo(x(i), y(v)); });
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineTo(x(pts.length - 1), H - 6);
  ctx.lineTo(x(0), H - 6);
  ctx.closePath();
  ctx.fillStyle = 'rgba(56,189,248,0.12)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x(pts.length - 1), y(pts[pts.length - 1]), 4, 0, Math.PI * 2);
  ctx.fillStyle = '#22c55e';
  ctx.fill();
}

/* ---------- Solana (read-only) ---------- */

function rpc(method, params) {
  return fetch(RPC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: method, params: params })
  }).then(function (res) {
    if (!res.ok) throw new Error('Solana RPC HTTP ' + res.status);
    return res.json();
  }).then(function (json) {
    if (json.error) throw new Error('Solana RPC: ' + (json.error.message || 'unknown error'));
    return json.result;
  });
}

function getWalletProvider() {
  if (window.solana) return window.solana;
  if (window.solflare) return window.solflare;
  return null;
}

function refreshHolding() {
  var box = $('holdingBox');
  if (!currentToken) { box.textContent = 'Check a token first.'; return; }
  if (!walletAddress) {
    box.textContent = 'Connect a wallet above to see if you hold this token.';
    return;
  }
  var m = currentToken.market;
  box.textContent = 'Reading your wallet on Solana mainnet…';
  var done = function (amount, symbol) {
    if (amount === null || amount === 0) {
      box.textContent = 'You don’t hold ' + symbol + ' in wallet ' + shortAddr(walletAddress) + '.';
    } else {
      var usd = amount * (m.current_price || 0);
      box.textContent = 'You hold ' + amount.toLocaleString('en-US', { maximumFractionDigits: 6 }) +
        ' ' + symbol + ' in wallet ' + shortAddr(walletAddress) +
        (usd ? ' — about ' + fmtCompact(usd) + ' at the live price.' : '.');
    }
  };
  if (currentToken.mint === null && m.id === 'solana') {
    rpc('getBalance', [walletAddress]).then(function (res) {
      done((res && res.value ? res.value : 0) / 1e9, 'SOL');
    }).catch(function (e) { box.textContent = 'Could not read your SOL balance: ' + e.message; });
    return;
  }
  if (!currentToken.mint) { box.textContent = 'No Solana mint for this token, so the holding check cannot run.'; return; }
  var mint = currentToken.mint;
  var programs = [TOKEN_PROGRAM, TOKEN_2022_PROGRAM];
  Promise.all(programs.map(function (prog) {
    return rpc('getTokenAccountsByOwner', [walletAddress, { programId: prog }, { encoding: 'jsonParsed' }])
      .then(function (res) { return (res && res.value) || []; })
      .catch(function () { return []; });
  })).then(function (groups) {
    var accounts = groups[0].concat(groups[1]);
    for (var i = 0; i < accounts.length; i++) {
      var info = accounts[i].account && accounts[i].account.data && accounts[i].account.data.parsed &&
        accounts[i].account.data.parsed.info;
      if (info && info.mint === mint) {
        done(info.tokenAmount ? info.tokenAmount.uiAmount : 0, (m.symbol || '').toUpperCase());
        return;
      }
    }
    done(0, (m.symbol || '').toUpperCase());
  }).catch(function (e) { box.textContent = 'Could not read your token accounts: ' + e.message; });
}

function connectWallet() {
  var provider = getWalletProvider();
  var status = $('walletStatus');
  var btn = $('walletBtn');
  if (!provider) {
    status.textContent = 'No Solana wallet detected in this browser. Install Phantom or Solflare, then try again.';
    status.className = 'wallet-status';
    return;
  }
  if (walletAddress) {
    if (provider.disconnect) { try { provider.disconnect(); } catch (e) { /* ignore */ } }
    walletAddress = null;
    btn.textContent = 'Connect wallet';
    status.textContent = 'Wallet disconnected.';
    status.className = 'wallet-status';
    refreshHolding();
    return;
  }
  status.textContent = 'Waiting for your wallet…';
  provider.connect().then(function (res) {
    walletAddress = (res && res.publicKey ? res.publicKey.toString() : provider.publicKey && provider.publicKey.toString());
    if (!walletAddress) throw new Error('Wallet did not return an address.');
    btn.textContent = 'Disconnect ' + shortAddr(walletAddress);
    status.textContent = 'Connected: ' + walletAddress + ' (read-only — this app never asks you to sign anything).';
    status.className = 'wallet-status connected';
    refreshHolding();
  }).catch(function (e) {
    status.textContent = 'Wallet connection failed: ' + (e && e.message ? e.message : e);
    status.className = 'wallet-status';
  });
}

/* ---------- search flow ---------- */

function checkToken(query) {
  showStatus('Checking live CoinGecko data…', 'loading');
  $('result').hidden = true;
  resolveToken(query)
    .then(function (token) {
      return Promise.all([fetchMarket(token.id), fetchChart(token.id)]).then(function (parts) {
        return { token: token, market: parts[0], chart: parts[1] };
      });
    })
    .then(function (r) {
      hideStatus();
      renderToken(r.market, r.token, r.chart);
    })
    .catch(function (e) {
      showStatus(cgErrorMessage(e), 'error');
    });
}

function buildChips() {
  var wrap = $('popularChips');
  POPULAR.forEach(function (t) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = t.label;
    b.addEventListener('click', function () {
      $('query').value = t.label;
      checkTokenById(t);
    });
    wrap.appendChild(b);
  });
}

function checkTokenById(t) {
  showStatus('Checking live CoinGecko data…', 'loading');
  $('result').hidden = true;
  Promise.all([fetchMarket(t.id), fetchChart(t.id)]).then(function (parts) {
    hideStatus();
    renderToken(parts[0], { id: t.id, mint: t.mint, onSolana: true }, parts[1]);
  }).catch(function (e) {
    showStatus(cgErrorMessage(e), 'error');
  });
}

document.addEventListener('DOMContentLoaded', function () {
  buildChips();
  updateKeyStatus();
  $('apiKeySave').addEventListener('click', saveApiKey);
  $('apiKeyClear').addEventListener('click', clearApiKey);
  $('apiKeyInput').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') { ev.preventDefault(); saveApiKey(); }
  });
  $('searchForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var q = $('query').value.trim();
    if (q) checkToken(q);
  });
  $('walletBtn').addEventListener('click', connectWallet);
  // If a wallet is already trusted/connected, Phantom exposes it on load.
  var provider = getWalletProvider();
  if (provider && provider.isConnected && provider.publicKey) {
    walletAddress = provider.publicKey.toString();
    $('walletBtn').textContent = 'Disconnect ' + shortAddr(walletAddress);
    $('walletStatus').textContent = 'Connected: ' + walletAddress + ' (read-only — this app never asks you to sign anything).';
    $('walletStatus').className = 'wallet-status connected';
  }
});
