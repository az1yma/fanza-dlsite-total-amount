// ==UserScript==
// @name         fanza-dlsite-total-amount
// @namespace    fanza-dlsite-total-amount
// @version      1.0.4
// @description  DLsiteとFANZA(DMM)の購入履歴から累計購入金額を集計し、まとめてツイートできるようにします
// @license      Apache-2.0
// @homepageURL  https://github.com/az1yma/fanza-dlsite-total-amount
// @updateURL    https://raw.githubusercontent.com/az1yma/fanza-dlsite-total-amount/main/fanza-dlsite-total-amount.user.js
// @downloadURL  https://raw.githubusercontent.com/az1yma/fanza-dlsite-total-amount/main/fanza-dlsite-total-amount.user.js
// @match        https://www.dlsite.com/*/mypage/userbuy*
// @match        https://payment.dmm.co.jp/history*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @run-at       document-idle
// @noframes
// ==/UserScript==

// Copyright 2026 az1yma
// SPDX-License-Identifier: Apache-2.0

// 購入履歴のURLとHTML構造は以下を参考にしました。
//   DLsite: https://github.com/darekasan/dlsite-userbuy
//   FANZA : https://github.com/ekuinox/fanza-total-spending-extension (Apache-2.0)

(function () {
  'use strict';

  const DLSITE_URL = 'https://www.dlsite.com/maniax/mypage/userbuy/=/type/all/start/all/sort/1/order/1/page/';
  const FANZA_URL = 'https://payment.dmm.co.jp/history';
  const DLSITE_PAGE = 'https://www.dlsite.com/maniax/mypage/userbuy';
  const FANZA_PAGE = 'https://payment.dmm.co.jp/history/';
  const WAIT_MS = 500; // サーバーに負荷をかけないためのリクエスト間隔

  const SITES = {
    dlsite: { label: 'DLsite', unit: '作品', page: DLSITE_PAGE, collect: collectDlsite },
    fanza: { label: 'FANZA(DMM)', unit: '件', page: FANZA_PAGE, collect: collectFanza },
  };
  const current = location.hostname === 'www.dlsite.com' ? 'dlsite' : 'fanza';

  // ---------- 集計 ----------

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const yen = (n) => `${n.toLocaleString('ja-JP')}円`;

  /** 円の金額を読み取る。円と判断できなければ null(ドル表示などを円として足さないため) */
  function parseYen(text) {
    const s = text.trim();
    const m =
      s.match(/([\d,]+)\s*(?:円|JPY)/) ||
      s.match(/(?:¥|¥|JPY)\s*([\d,]+)/) ||
      s.match(/^([\d,]+)$/);
    const digits = m ? m[1].replace(/,/g, '') : '';
    return digits ? Number(digits) : null;
  }

  async function fetchDoc(url, options) {
    let res;
    try {
      res = await fetch(url, { credentials: 'include', ...options });
    } catch (e) {
      throw new Error('通信に失敗しました。ログイン状態を確認してください。');
    }
    if (!res.ok) throw new Error(`取得に失敗しました (HTTP ${res.status})。`);
    return new DOMParser().parseFromString(await res.text(), 'text/html');
  }

  async function collectDlsite(progress) {
    const result = { total: 0, count: 0, unreadable: 0 };
    let lastPage = 1;
    for (let page = 1; page <= lastPage; page++) {
      progress(`${page} / ${page === 1 ? '?' : lastPage} ページ目を取得中…`);
      if (page > 1) await sleep(WAIT_MS);
      const doc = await fetchDoc(DLSITE_URL + page);

      doc.querySelectorAll('.page_no a[data-value]').forEach((a) => {
        lastPage = Math.max(lastPage, parseInt(a.dataset.value, 10) || 1);
      });

      let rows = 0;
      doc.querySelectorAll('.work_list_main tr:not(.item_name)').forEach((tr) => {
        const cell = tr.querySelector('.work_price');
        if (!cell && !tr.querySelector('.work_name')) return;
        rows++;
        const price = cell ? parseYen(cell.textContent) : null;
        if (price === null) {
          result.unreadable++;
        } else {
          result.total += price;
          result.count++;
        }
      });
      if (rows === 0) {
        throw new Error(`${page}ページ目に購入履歴が見つかりません。未ログインか、ページ構造が変わった可能性があります。`);
      }
    }
    return result;
  }

  async function collectFanza(progress) {
    const select = document.querySelector('#purchaseDate');
    const months = select
      ? [...new Set([...select.options].map((o) => o.value))].filter((v) => /^\d{4}\D?\d{1,2}$/.test(v))
      : [];
    if (months.length === 0) {
      throw new Error('購入月の一覧が見つかりません。未ログインか、ページ構造が変わった可能性があります。');
    }

    const result = { total: 0, count: 0, unreadable: 0 };
    for (let i = 0; i < months.length; i++) {
      progress(`${months[i]} を取得中… (${i + 1} / ${months.length})`);
      if (i > 0) await sleep(WAIT_MS);
      const doc = await fetchDoc(FANZA_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ purchaseDate: months[i] }).toString(),
      });
      // 途中でログインが切れた場合などに、少ない金額のまま完了させない
      if (!doc.querySelector('#purchaseDate')) {
        throw new Error(`${months[i]} の購入履歴を取得できませんでした。ログインし直してください。`);
      }
      doc.querySelectorAll('td.grand-total').forEach((td) => {
        const price = parseYen(td.textContent);
        if (price === null) {
          result.unreadable++;
        } else {
          result.total += price;
          result.count++;
        }
      });
    }
    if (result.count + result.unreadable === 0) {
      throw new Error('購入金額が1件も見つかりません。ページ構造が変わった可能性があります。');
    }
    return result;
  }

  // ---------- 保存とツイート文 ----------

  const load = () =>
    Object.keys(SITES)
      .map((key) => ({ ...SITES[key], key, data: GM_getValue(key, null) }))
      .filter((s) => s.data);

  function buildTweet(saved) {
    const lines = saved.map((s) => `${s.label}：${yen(s.data.total)}（${s.data.count.toLocaleString('ja-JP')}${s.unit}）`);
    if (saved.length > 1) {
      lines.push(`合計：${yen(saved.reduce((sum, s) => sum + s.data.total, 0))}`);
    }
    return `私の累計購入金額\n${lines.join('\n')}\n#DLSiteFANZA購入金額`;
  }

  // ---------- 画面 ----------

  function el(tag, css, text) {
    const e = document.createElement(tag);
    e.style.cssText = css;
    if (text) e.textContent = text;
    return e;
  }
  const BUTTON = 'all:revert;padding:6px 12px;border:0;border-radius:6px;color:#fff;font-size:13px;cursor:pointer;';

  const host = el('div', 'position:fixed;right:16px;bottom:16px;z-index:2147483647;');
  const panel = el(
    'div',
    'box-sizing:border-box;width:300px;padding:14px;background:#fff;color:#222;border:1px solid #ccc;border-radius:10px;' +
      'box-shadow:0 4px 16px rgba(0,0,0,.25);font:13px/1.6 sans-serif;text-align:left;'
  );
  const header = el('div', 'display:flex;justify-content:space-between;align-items:center;font-weight:bold;');
  const closeButton = el('button', 'all:revert;border:0;background:none;color:#222;font-size:16px;cursor:pointer;', '×');
  closeButton.title = '閉じる';
  header.append(el('span', '', '累計購入金額'), closeButton);
  const list = el('div', 'margin:8px 0;');
  const status = el('div', 'margin:8px 0;white-space:pre-wrap;');
  const textarea = el(
    'textarea',
    'all:revert;box-sizing:border-box;width:100%;height:120px;margin:0 0 8px;background:#fff;color:#222;font:12px/1.5 sans-serif;'
  );
  const buttons = el('div', 'display:flex;gap:8px;flex-wrap:wrap;');
  const runButton = el('button', `${BUTTON}background:#2563eb;`, `${SITES[current].label}を集計`);
  const tweetButton = el('button', `${BUTTON}background:#111;`, 'ツイート');
  const clearButton = el('button', `${BUTTON}background:#777;`, '結果を消去');
  buttons.append(runButton, tweetButton, clearButton);
  panel.append(header, list, status, textarea, buttons);
  host.attachShadow({ mode: 'open' }).append(panel);

  function render() {
    const saved = load();
    list.replaceChildren();
    for (const [key, site] of Object.entries(SITES)) {
      const hit = saved.find((s) => s.key === key);
      const row = el('div', 'display:flex;justify-content:space-between;');
      row.append(el('span', '', site.label));
      if (hit) {
        const value = el('span', '', yen(hit.data.total));
        value.title = `${new Date(hit.data.at).toLocaleString('ja-JP')} に集計`;
        row.append(value);
      } else if (key === current) {
        row.append(el('span', 'color:#777;', '未集計'));
      } else {
        const link = el('a', 'color:#2563eb;', '未集計（履歴を開く）');
        link.href = site.page;
        link.target = '_blank';
        link.rel = 'noopener';
        row.append(link);
      }
      list.append(row);
    }
    if (saved.length > 1) {
      const row = el('div', 'display:flex;justify-content:space-between;border-top:1px solid #ccc;font-weight:bold;');
      row.append(el('span', '', '合計'), el('span', '', yen(saved.reduce((sum, s) => sum + s.data.total, 0))));
      list.append(row);
    }
    const has = saved.length > 0;
    textarea.style.display = tweetButton.style.display = clearButton.style.display = has ? '' : 'none';
    textarea.value = has ? buildTweet(saved) : '';
  }

  runButton.addEventListener('click', async () => {
    runButton.disabled = clearButton.disabled = true;
    try {
      const result = await SITES[current].collect((message) => {
        status.textContent = message;
      });
      GM_setValue(current, { ...result, at: Date.now() });
      render();
      status.textContent =
        `集計が完了しました（${result.count}${SITES[current].unit}）。` +
        (result.unreadable ? `\n⚠ 円の金額を読み取れない履歴が${result.unreadable}件あり、合計に含めていません。` : '');
    } catch (e) {
      console.error('[累計購入金額]', e);
      status.textContent = `⚠ ${e.message}`;
    } finally {
      runButton.disabled = clearButton.disabled = false;
    }
  });

  // 投稿画面を開くだけで、投稿自体はユーザーが行う
  tweetButton.addEventListener('click', () => {
    window.open(`https://x.com/intent/tweet?text=${encodeURIComponent(textarea.value)}`, '_blank', 'noopener');
  });

  clearButton.addEventListener('click', () => {
    Object.keys(SITES).forEach((key) => GM_deleteValue(key));
    status.textContent = '';
    render();
  });

  closeButton.addEventListener('click', () => host.remove());

  // もう一方のサイトを別タブで集計して戻ってきたときに反映する(編集中の文面は消さない)
  let lastSeen = JSON.stringify(load());
  window.addEventListener('focus', () => {
    const now = JSON.stringify(load());
    if (now !== lastSeen) render();
    lastSeen = now;
  });

  render();
  document.body.append(host);
})();
