(() => {
  if (window.__piscaAutofillLoaded) return;
  window.__piscaAutofillLoaded = true;

  const PAGE_SOURCE = "pisca-crm";
  const EXT_SOURCE = "pisca-autofill-ext";
  const isTop = window.top === window;

  // ------------------------------------------------------------------
  // 1. CRM のページ：CRM からの「フォームを開いて」を受け取る
  // ------------------------------------------------------------------
  if (isTop && document.querySelector('meta[name="pisca-crm-autofill"]')) {
    const reply = (data) => window.postMessage({ source: EXT_SOURCE, ...data }, location.origin);
    reply({ type: "ready" });

    // 拡張から：開いたフォームに「営業お断り」があった／読み違いとして入力した → CRM に伝える
    chrome.runtime.onMessage.addListener((msg) => {
      if (!msg || (msg.type !== "lead-refused" && msg.type !== "lead-refusal-overridden")) return;
      reply({
        type: msg.type,
        leadId: msg.leadId,
        requestId: msg.requestId,
        snippet: msg.snippet,
        url: msg.url,
      });
    });

    window.addEventListener("message", async (e) => {
      if (e.source !== window || e.origin !== location.origin) return;
      const msg = e.data;
      if (!msg || msg.source !== PAGE_SOURCE) return;

      if (msg.type === "ping") return reply({ type: "ready" });
      if (msg.type !== "open-form") return;

      try {
        const open = {
          type: "open",
          url: msg.url,
          payload: msg.payload,
          leadId: typeof msg.leadId === "string" ? msg.leadId : null,
          requestId: msg.id,
        };
        let res = await chrome.runtime.sendMessage(open);
        if (res && res.needApproval) {
          const ok = window.confirm(
            `「PiscaCreate フォーム自動入力」拡張機能：\n${location.origin} から問い合わせフォームを開いて入力することを許可しますか？\n（許可は一度だけで、次回からは聞きません）`
          );
          if (!ok) return reply({ type: "result", id: msg.id, ok: false, reason: "許可されませんでした" });
          await chrome.runtime.sendMessage({ type: "approve" });
          res = await chrome.runtime.sendMessage(open);
        }
        reply({ type: "result", id: msg.id, ok: !!(res && res.ok), reason: res && res.reason });
      } catch (err) {
        reply({ type: "result", id: msg.id, ok: false, reason: String(err && err.message ? err.message : err) });
      }
    });
    return;
  }

  // ------------------------------------------------------------------
  // 2. フォームのページ：拡張から開いたタブなら入力する
  // ------------------------------------------------------------------
  start();

  async function start() {
    let payload = null;
    // タブを開いた直後は内容の登録が間に合わないことがあるので少し待つ
    for (let i = 0; i < 3 && !payload; i++) {
      try {
        const res = await chrome.runtime.sendMessage({ type: "get-fill" });
        if (res && res.ok) payload = res.payload;
      } catch {
        return;
      }
      if (!payload) await sleep(400);
    }
    if (!payload) return;

    // 「営業お断り」の記載があれば入力しない
    const refusal = findRefusal();
    if (refusal) {
      if (isTop) {
        chrome.runtime.sendMessage({ type: "refused", snippet: refusal, url: location.href }).catch(() => {});
        showRefusalPanel(payload, refusal);
      }
      return;
    }
    if (!isTop) {
      // iframe のフォーム：親ページに「営業お断り」が書かれていないか確認を待つ
      await sleep(1200);
      const again = await chrome.runtime.sendMessage({ type: "get-fill" }).catch(() => null);
      if (!again || !again.ok) return;
    }

    // 入力欄が JavaScript で後から描かれるフォームもあるので、何回か試す
    let result = null;
    for (let i = 0; i < 8; i++) {
      result = fillForm(payload);
      if (result.filled.length > 0) break;
      await sleep(1000);
    }
    if (result && result.filled.length > 0) {
      chrome.runtime.sendMessage({ type: "filled", count: result.filled.length }).catch(() => {});
      showPanel(payload, result);
      return;
    }
    if (isTop) {
      // iframe の中のフォームに入ったかを確認してから案内を出す
      await sleep(1500);
      const status = await chrome.runtime.sendMessage({ type: "status" }).catch(() => null);
      if (!status || !status.filled) showPanel(payload, { filled: [], missing: [], notes: [] });
    }
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  // ------------------------------------------------------------------
  // 営業お断りの検出
  // ------------------------------------------------------------------
  function findRefusal() {
    const text = (document.body ? document.body.innerText : "")
      .replace(/営業(時間|日|所|部|中|開始|終了|カレンダー|案内|拠点|エリア)/g, "□□");
    const m = text.match(
      /[^。\n]{0,40}(営業|セールス|勧誘|売り込み|広告|宣伝)[^。\n]{0,30}(お断り|ご遠慮|禁止|受け付けて?おりません|受付(し|致し|いたし)ておりません|お控え|控えて|対応(いた|致)しかね|返信(いた|致)しません)[^。\n]{0,20}/
    );
    return m ? m[0].replace(/□□/g, "営業…").trim() : null;
  }

  // ------------------------------------------------------------------
  // 入力欄の判定
  // ------------------------------------------------------------------
  function isVisible(el) {
    if (el.disabled || el.readOnly) return false;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") return false;
    return el.getClientRects().length > 0;
  }

  function text(el) {
    return el ? (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim() : "";
  }

  /** 見出し（ラベル）の文字と、name/id などの属性 */
  function describe(el) {
    const jp = [];
    if (el.id) {
      try {
        const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (l) jp.push(text(l));
      } catch {}
    }
    const wrapLabel = el.closest("label");
    if (wrapLabel) jp.push(text(wrapLabel));
    const labelledby = el.getAttribute("aria-labelledby");
    if (labelledby) {
      for (const id of labelledby.split(/\s+/)) jp.push(text(document.getElementById(id)));
    }
    jp.push(el.getAttribute("aria-label") || "", el.getAttribute("placeholder") || "", el.getAttribute("title") || "");
    const near = jp.filter(Boolean).join(" ").toLowerCase();

    const tr = el.closest("tr");
    if (tr) {
      const th = tr.querySelector("th");
      if (th) jp.push(text(th));
    }
    const dd = el.closest("dd");
    if (dd) {
      let dt = dd.previousElementSibling;
      while (dt && dt.tagName !== "DT") dt = dt.previousElementSibling;
      if (dt) jp.push(text(dt));
    }
    // div レイアウト：入力欄の近くにある短い文字
    if (!tr && !dd) {
      let p = el.parentElement;
      for (let i = 0; i < 4 && p && p !== document.body; i++, p = p.parentElement) {
        const fields = p.querySelectorAll("input:not([type=hidden]), textarea, select");
        if (fields.length > 3) break;
        const t = text(p);
        if (t && t.length <= 60) {
          jp.push(t);
          break;
        }
        const prev = p.previousElementSibling;
        if (prev && !prev.querySelector("input, textarea, select")) {
          const pt = text(prev);
          if (pt && pt.length <= 40) {
            jp.push(pt);
            break;
          }
        }
      }
    }
    const attr = [el.name, el.id, el.getAttribute("autocomplete"), el.className]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return { jp: jp.filter(Boolean).join(" ").toLowerCase(), near, attr };
  }

  function classify(el) {
    const tag = el.tagName;
    const type = (el.getAttribute("type") || "text").toLowerCase();
    if (tag === "INPUT" && !["text", "email", "tel", "url", "number", ""].includes(type)) return null;

    const { jp, near, attr } = describe(el);
    const all = `${jp} ${attr}`;
    const sub = `${near} ${attr}`;
    // 姓・名のどちらか。欄のすぐそばの文字を優先し、見出し全体は片方しか当てはまらないときだけ使う
    const side = (lastRe, firstRe) => {
      if (lastRe.test(sub)) return "last";
      if (firstRe.test(sub)) return "first";
      const l = lastRe.test(all);
      const f = firstRe.test(all);
      if (l && !f) return "last";
      if (f && !l) return "first";
      return null;
    };

    if (/検索|search/.test(all) && tag !== "TEXTAREA") return null;
    if (/fax|ファックス|ファクス/.test(all)) return null;
    if (/部署|役職|department|position|division/.test(all)) return null;

    if (tag === "TEXTAREA") {
      if (/住所|所在地|address/.test(all) && !/内容|本文|message|inquiry|comment/.test(all)) return "address";
      return "body";
    }

    if (type === "email" || /メール|mail/.test(all)) return "email";

    if (/フリガナ|ふりがな|カナ|かな|kana|furigana|yomi|セイ|メイ/.test(all)) {
      if (/会社|企業|法人|社名|company|corp/.test(all)) return "companyKana";
      const s = side(
        /セイ|姓|last|family|sei\b|_sei|sei_|name1|name_1|kana1|kana_1/,
        /メイ|first|given|mei\b|_mei|mei_|name2|name_2|kana2|kana_2/
      );
      return s === "last" ? "lastNameKana" : s === "first" ? "firstNameKana" : "fullNameKana";
    }

    if (/郵便|〒|zip|postal|postcode|post_code/.test(all)) return "zip";
    if (type === "tel" || /電話|携帯|tel|phone/.test(all)) return "tel";
    if (type === "url" || /url|ホームページ|ウェブサイト|webサイト|website|\bhp\b/.test(all)) return "url";
    if (/会社|企業|法人|団体|組織|貴社|御社|社名|屋号|店舗名|事業者名|company|corp|organization|organisation/.test(all)) return "company";
    if (/件名|題名|タイトル|subject/.test(all)) return "subject";
    if (/都道府県|prefecture|pref\b/.test(all)) return "prefecture";
    if (/住所|所在地|address|addr|市区町村/.test(all)) return "address";

    if (/氏名|名前|お名前|ご担当|担当者|name/.test(all) || /^(姓|名)\b|^(姓|名)$/.test(jp.trim())) {
      const s = side(
        /姓|苗字|last|family|sei\b|_sei|sei_|name1|name_1|name-1/,
        /(^|[^氏前者])名(\s|$|（|\()|first|given|mei\b|_mei|mei_|name2|name_2|name-2/
      );
      return s === "last" ? "lastName" : s === "first" ? "firstName" : "fullName";
    }
    if (/内容|本文|ご用件|ご質問|お問い?合わ?せ|message|inquiry|comment/.test(all)) return "body";
    return null;
  }

  // ------------------------------------------------------------------
  // 入力
  // ------------------------------------------------------------------
  function setValue(el, value) {
    const proto =
      el.tagName === "TEXTAREA"
        ? HTMLTextAreaElement.prototype
        : el.tagName === "SELECT"
          ? HTMLSelectElement.prototype
          : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
    el.focus({ preventScroll: true });
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function mark(el, color) {
    el.style.setProperty("outline", `2px solid ${color}`, "important");
    el.style.setProperty("outline-offset", "1px", "important");
    if (color === "#f59e0b") el.style.setProperty("background-color", "#fffbeb", "important");
  }

  function isRequired(el) {
    if (el.required || el.getAttribute("aria-required") === "true") return true;
    const { jp } = describe(el);
    return /必須|required|\*/.test(jp);
  }

  function fillForm(p) {
    const filled = [];
    const notes = [];
    const fields = [...document.querySelectorAll("input, textarea, select")].filter(isVisible);

    const groups = {};
    for (const el of fields) {
      if (el.tagName === "SELECT") continue;
      const k = classify(el);
      if (!k) continue;
      (groups[k] = groups[k] || []).push(el);
    }

    // 見出しが1つで欄が2つ並んでいる「お名前 [  ] [  ]」は、前が姓・後ろが名
    const splitPair = (fullKey, lastKey, firstKey) => {
      const g = groups[fullKey];
      if (!g || g.length !== 2 || groups[lastKey] || groups[firstKey]) return;
      let a = g[0].parentElement;
      for (let i = 0; i < 3 && a && !a.contains(g[1]); i++) a = a.parentElement;
      if (!a || !a.contains(g[1])) return;
      groups[lastKey] = [g[0]];
      groups[firstKey] = [g[1]];
      delete groups[fullKey];
    };
    splitPair("fullName", "lastName", "firstName");
    splitPair("fullNameKana", "lastNameKana", "firstNameKana");

    // 姓・名が片方しか見つからなければ、フルネーム欄として扱う
    const mergeInto = (from, to) => {
      groups[to] = [...(groups[to] || []), ...groups[from]];
      delete groups[from];
    };
    if (groups.lastName && !groups.firstName) mergeInto("lastName", "fullName");
    if (groups.firstName && !groups.lastName) mergeInto("firstName", "fullName");
    if (groups.lastNameKana && !groups.firstNameKana) mergeInto("lastNameKana", "fullNameKana");
    if (groups.firstNameKana && !groups.lastNameKana) mergeInto("firstNameKana", "fullNameKana");

    const values = {
      company: p.company,
      companyKana: p.companyKana,
      lastName: p.lastName,
      firstName: p.firstName,
      fullName: `${p.lastName} ${p.firstName}`,
      lastNameKana: p.lastNameKana,
      firstNameKana: p.firstNameKana,
      fullNameKana: `${p.lastNameKana} ${p.firstNameKana}`,
      email: p.email,
      url: p.url,
      subject: p.subject,
      prefecture: p.prefecture,
      address: p.address,
      body: p.body,
    };

    function put(el, value, label) {
      if (!value || el.value) return; // すでに入っている欄はさわらない
      setValue(el, value);
      mark(el, "#f59e0b");
      filled.push(label);
      if (el.maxLength > 0 && value.length > el.maxLength) {
        notes.push(`「${label}」は ${el.maxLength} 文字までの欄です（${value.length} 文字入れました）。短くしてください。`);
      }
    }

    const LABELS = {
      company: "会社名", companyKana: "会社名フリガナ", lastName: "姓", firstName: "名", fullName: "お名前",
      lastNameKana: "セイ", firstNameKana: "メイ", fullNameKana: "フリガナ", email: "メール",
      url: "URL", subject: "件名", prefecture: "都道府県", address: "住所", body: "本文",
    };

    for (const [k, els] of Object.entries(groups)) {
      if (k === "tel" || k === "zip") continue;
      if (k === "body") {
        put(els[0], values.body, LABELS.body);
        continue;
      }
      if (k === "address") {
        // 住所欄が「市区町村」「番地・建物」などに分かれていても、最初の欄にまとめて入れる
        // 都道府県欄（入力欄・セレクト）が別にあるときは、住所から県名を除く
        const hasPref =
          !!groups.prefecture ||
          fields.some((f) => f.tagName === "SELECT" && /都道府県|prefecture|pref/.test(`${describe(f).jp} ${describe(f).attr}`));
        put(els[0], hasPref ? p.address.replace(p.prefecture, "") : p.address, LABELS.address);
        continue;
      }
      for (const el of els) put(el, values[k], LABELS[k]);
    }

    // 電話番号：3つに分かれている欄
    if (groups.tel) {
      const parts = p.tel.split("-");
      if (groups.tel.length === 3 && parts.length === 3) groups.tel.forEach((el, i) => put(el, parts[i], "電話番号"));
      else groups.tel.forEach((el) => put(el, el.maxLength > 0 && el.maxLength < 12 ? p.tel.replace(/-/g, "") : p.tel, "電話番号"));
    }
    if (groups.zip && p.zip) {
      const parts = p.zip.split("-");
      if (groups.zip.length === 2 && parts.length === 2) groups.zip.forEach((el, i) => put(el, parts[i], "郵便番号"));
      else groups.zip.forEach((el) => put(el, p.zip, "郵便番号"));
    }

    // セレクト：都道府県、お問い合わせ種別（「その他」）
    for (const el of fields.filter((f) => f.tagName === "SELECT")) {
      if (el.selectedIndex > 0) continue;
      const { jp, attr } = describe(el);
      const all = `${jp} ${attr}`;
      const options = [...el.options];
      let opt = null;
      if (/都道府県|prefecture|pref/.test(all)) opt = options.find((o) => o.text.trim() === p.prefecture);
      else if (/種別|種類|項目|カテゴリ|category|ご用件|内容|type|subject|件名/.test(all))
        opt = options.find((o) => /その他|other/i.test(o.text));
      if (opt) {
        setValue(el, opt.value);
        mark(el, "#f59e0b");
        filled.push(/都道府県|pref/.test(all) ? "都道府県" : `種別（${opt.text.trim()}）`);
      }
    }

    // ラジオ：お問い合わせ種別の「その他」だけ選ぶ
    const radioNames = new Set(fields.filter((f) => f.type === "radio").map((f) => f.name));
    for (const name of radioNames) {
      const radios = fields.filter((f) => f.type === "radio" && f.name === name);
      if (radios.some((r) => r.checked)) continue;
      const other = radios.find((r) => /その他|other/i.test(describe(r).jp));
      const groupText = describe(radios[0]).jp + " " + name;
      if (other && /種別|種類|項目|カテゴリ|category|ご用件|内容|type/i.test(groupText)) {
        other.click();
        filled.push("種別（その他）");
      }
    }

    // 同意チェックは本人が確認して押す
    for (const el of fields.filter((f) => f.type === "checkbox" && !f.checked)) {
      if (/同意|承諾|プライバシー|個人情報|privacy|agree|policy/i.test(describe(el).jp + describe(el).attr)) {
        mark(el, "#dc2626");
        notes.push("個人情報の取り扱いなどへの「同意」チェックは、内容を確認してご自身でチェックしてください。");
        break;
      }
    }

    // 必須なのに空の欄
    const missing = [];
    if (filled.length > 0) {
      for (const el of fields) {
        if (["checkbox", "radio", "hidden", "submit", "button"].includes(el.type)) continue;
        if (el.tagName === "SELECT" ? el.selectedIndex > 0 && el.value : el.value) continue;
        if (!isRequired(el)) continue;
        mark(el, "#dc2626");
        const { jp } = describe(el);
        missing.push(jp.replace(/必須|\*/g, "").trim().slice(0, 20) || el.name || "（名前なし）");
      }
    }

    return { filled: [...new Set(filled)], missing: [...new Set(missing)], notes: [...new Set(notes)] };
  }

  // ------------------------------------------------------------------
  // 画面右下の案内
  // ------------------------------------------------------------------
  function panelRoot() {
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;";
    const root = host.attachShadow({ mode: "open" });
    document.documentElement.appendChild(host);
    return { host, root };
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  const STYLE = `
    .box{font:13px/1.6 -apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif;color:#1e293b;background:#fff;
      border:1px solid #e2e8f0;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:14px 16px;width:320px;max-width:calc(100vw - 32px)}
    .title{font-weight:700;font-size:13px;margin:0 0 6px;display:flex;justify-content:space-between;gap:8px}
    .x{all:unset;cursor:pointer;color:#94a3b8;font-size:16px;line-height:1}
    p{margin:4px 0} ul{margin:4px 0;padding-left:18px}
    .ok{color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:6px 8px}
    .ng{color:#991b1b;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:6px 8px}
    .note{color:#475569;font-size:12px}
    button.b{all:unset;cursor:pointer;margin-top:8px;margin-right:6px;padding:4px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px}
    button.b:hover{background:#f1f5f9}
  `;

  function showPanel(p, result) {
    const { host, root } = panelRoot();
    const filledHtml = result.filled.length
      ? `<p class="ok">${result.filled.length} 項目を入力しました（黄色の枠）：${esc(result.filled.join("・"))}</p>`
      : `<p class="ng">入力欄を見つけられませんでした。「本文をコピー」から貼り付けてください。</p>`;
    const missingHtml = result.missing.length
      ? `<p class="ng">未入力の必須項目（赤い枠）：${esc(result.missing.join("・"))}</p>`
      : "";
    const notesHtml = result.notes.length ? `<ul class="note">${result.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : "";
    root.innerHTML = `<style>${STYLE}</style>
      <div class="box">
        <p class="title"><span>PiscaCreate フォーム自動入力</span><button class="x" title="閉じる">×</button></p>
        ${filledHtml}${missingHtml}${notesHtml}
        <p class="note"><b>送信ボタンはご自身で押してください。</b>送ったら CRM に戻って「送信済みにする」を押してください。</p>
        <button class="b copy">本文をコピー</button>
      </div>`;
    root.querySelector(".x").onclick = () => host.remove();
    root.querySelector(".copy").onclick = async (e) => {
      try {
        await navigator.clipboard.writeText(p.body);
        e.target.textContent = "コピーしました";
      } catch {
        e.target.textContent = "コピーできませんでした";
      }
    };
  }

  function showRefusalPanel(p, snippet) {
    const { host, root } = panelRoot();
    root.innerHTML = `<style>${STYLE}</style>
      <div class="box">
        <p class="title"><span>PiscaCreate フォーム自動入力</span><button class="x" title="閉じる">×</button></p>
        <p class="ng"><b>このページには営業をお断りする記載があります。</b><br>「${esc(snippet)}」</p>
        <p class="note">入力はしていません。CRM のこのリードの「営業お断り」に自動でチェックを入れました（このフォームの送信記録も取り消しています）。</p>
        <p class="note">営業のお断りではない（読み違い）場合だけ、下のボタンで入力できます。CRM のチェックも外れます。</p>
        <button class="b force">読み違いなので入力する</button>
      </div>`;
    root.querySelector(".x").onclick = () => host.remove();
    root.querySelector(".force").onclick = () => {
      host.remove();
      chrome.runtime.sendMessage({ type: "overridden" }).catch(() => {});
      const result = fillForm(p);
      if (result.filled.length) chrome.runtime.sendMessage({ type: "filled", count: result.filled.length }).catch(() => {});
      showPanel(p, result);
    };
  }
})();
