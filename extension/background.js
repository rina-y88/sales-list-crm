// フォームを開いたタブごとに、入力する内容を覚えておく（30分で破棄）
const TTL_MS = 30 * 60 * 1000;
const key = (tabId) => `fill:${tabId}`;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handle(msg, sender).then(sendResponse, (err) =>
    sendResponse({ ok: false, reason: String(err && err.message ? err.message : err) })
  );
  return true;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(key(tabId));
});

/** フォームを開いた元の CRM タブに知らせる（タブが閉じられていたら何もしない） */
function notifyCrm(entry, msg) {
  if (!entry.leadId || !entry.requestId || entry.openerTabId == null) return;
  chrome.tabs
    .sendMessage(entry.openerTabId, { ...msg, leadId: entry.leadId, requestId: entry.requestId })
    .catch(() => {});
}

async function approvedOrigins() {
  const { approved = [] } = await chrome.storage.local.get("approved");
  return approved;
}

async function handle(msg, sender) {
  const origin = sender.origin || (sender.url ? new URL(sender.url).origin : "");

  switch (msg.type) {
    // CRM から：フォームを開いて入力を予約
    case "open": {
      if (!(await approvedOrigins()).includes(origin)) return { ok: false, needApproval: true };
      let url;
      try {
        url = new URL(msg.url);
      } catch {
        return { ok: false, reason: "フォームURLが正しくありません" };
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return { ok: false, reason: "フォームURLが正しくありません" };
      }
      const tab = await chrome.tabs.create({
        url: url.href,
        index: sender.tab ? sender.tab.index + 1 : undefined,
        openerTabId: sender.tab ? sender.tab.id : undefined,
      });
      await chrome.storage.session.set({
        [key(tab.id)]: {
          payload: msg.payload,
          at: Date.now(),
          filled: 0,
          // 営業お断りを見つけたときに知らせる先（CRM のタブとリード）
          leadId: typeof msg.leadId === "string" ? msg.leadId : null,
          requestId: typeof msg.requestId === "string" ? msg.requestId : null,
          openerTabId: sender.tab ? sender.tab.id : null,
        },
      });
      return { ok: true };
    }

    // CRM から：このCRMを許可（content.js で本人が確認したあと）
    case "approve": {
      const approved = await approvedOrigins();
      if (origin && !approved.includes(origin)) {
        approved.push(origin);
        await chrome.storage.local.set({ approved });
      }
      return { ok: true };
    }

    // フォームのページから：入力する内容があるか
    case "get-fill": {
      if (!sender.tab) return { ok: false };
      const k = key(sender.tab.id);
      const entry = (await chrome.storage.session.get(k))[k];
      if (!entry) return { ok: false };
      if (Date.now() - entry.at > TTL_MS) {
        await chrome.storage.session.remove(k);
        return { ok: false };
      }
      if (entry.refused) return { ok: false, refused: true };
      return { ok: true, payload: entry.payload };
    }

    // フォームのページから：何項目入れたか（iframe 内のフォームも含めて数える）
    case "filled": {
      if (!sender.tab) return { ok: false };
      const k = key(sender.tab.id);
      const entry = (await chrome.storage.session.get(k))[k];
      if (entry) {
        entry.filled = (entry.filled || 0) + (msg.count || 0);
        await chrome.storage.session.set({ [k]: entry });
      }
      return { ok: true };
    }

    // 親ページに「営業お断り」の記載があった（iframe のフォームにも入れない）
    case "refused": {
      if (!sender.tab) return { ok: false };
      const k = key(sender.tab.id);
      const entry = (await chrome.storage.session.get(k))[k];
      if (entry) {
        const first = !entry.refused && !entry.reported;
        entry.refused = true;
        entry.reported = true;
        await chrome.storage.session.set({ [k]: entry });
        if (first) {
          notifyCrm(entry, {
            type: "lead-refused",
            snippet: String(msg.snippet || "").slice(0, 200),
            url: String(msg.url || sender.url || "").slice(0, 500),
          });
        }
      }
      return { ok: true };
    }

    // フォームのページから：「読み違いなので入力する」を押した
    case "overridden": {
      if (!sender.tab) return { ok: false };
      const k = key(sender.tab.id);
      const entry = (await chrome.storage.session.get(k))[k];
      if (entry && entry.refused) {
        entry.refused = false;
        await chrome.storage.session.set({ [k]: entry });
        notifyCrm(entry, { type: "lead-refusal-overridden" });
      }
      return { ok: true };
    }

    case "status": {
      if (!sender.tab) return { ok: false };
      const k = key(sender.tab.id);
      const entry = (await chrome.storage.session.get(k))[k];
      return { ok: true, filled: entry ? entry.filled || 0 : 0 };
    }

    default:
      return { ok: false };
  }
}
