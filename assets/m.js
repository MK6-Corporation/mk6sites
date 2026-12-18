/* MK6 · métricas das landing pages (visitas, cliques no WhatsApp e formulários).
   Uso na LP: <script src="https://mk6-corporation.github.io/mk6sites/assets/m.js" data-lp="NOME" defer></script>
   Não guarda nada pessoal: só a LP, o tipo de evento, a origem (Instagram, anúncio...) e se é celular.
   Visitas da equipe MK6 (quem entrou no painel neste navegador) e de robôs não contam. */
(function () {
  "use strict";
  var API = "https://script.google.com/macros/s/AKfycbzyQ5smIWqXP-oH9tpV3OGPPeNgZ9DtgfI1sfg6-5cMVeCFYwOPzRzDfPPy3KI_WEwLrg/exec";
  var tag = document.currentScript || document.querySelector("script[data-lp]");
  var lp = tag && tag.getAttribute("data-lp");
  if (!lp || navigator.webdriver || /bot|crawl|spider|preview|lighthouse|headless/i.test(navigator.userAgent)) return;
  try { if (localStorage.getItem("mk6-equipe")) return; } catch (e) {}
  if (/[?&]mk6=equipe\b/.test(location.search)) { try { localStorage.setItem("mk6-equipe", "1"); } catch (e) {} return; }
  if (window.top !== window.self) return; // dentro de iframe (painel, artefato): não conta
  if (/-previa\//.test(location.pathname)) return; // cópia de prévia de alteração: não conta

  function origem() {
    var q = new URLSearchParams(location.search);
    var src = (q.get("utm_source") || "").toLowerCase(), med = (q.get("utm_medium") || "").toLowerCase();
    var pago = /cpc|paid|ads?$|anuncio|cpm|social_paid/.test(med);
    if (q.get("fbclid") && pago || /^(fb|facebook|ig|instagram|meta)$/.test(src) && pago) return "Anúncio Meta";
    if (q.get("gclid") || q.get("gbraid") || q.get("wbraid") || /google/.test(src) && pago) return "Anúncio Google";
    if (/^(ig|instagram)/.test(src)) return "Instagram";
    if (/^(fb|facebook)/.test(src)) return "Facebook";
    if (/whats/.test(src)) return "WhatsApp";
    if (/google/.test(src)) return "Google";
    if (src) return src.charAt(0).toUpperCase() + src.slice(1, 30);
    var ref = "";
    try { ref = document.referrer ? new URL(document.referrer).hostname : ""; } catch (e) {}
    if (q.get("fbclid")) return /instagram/.test(ref) ? "Instagram" : "Facebook";
    if (!ref || ref === location.hostname) return "Direto";
    if (/instagram\.com$/.test(ref)) return "Instagram";
    if (/facebook\.com$|fb\.com$/.test(ref)) return "Facebook";
    if (/whatsapp/.test(ref)) return "WhatsApp";
    if (/google\./.test(ref)) return "Google";
    if (/bing\.|yahoo\.|duckduckgo\./.test(ref)) return "Outras buscas";
    if (/tiktok\.com$/.test(ref)) return "TikTok";
    if (/youtube\.com$|youtu\.be$/.test(ref)) return "YouTube";
    return ref.replace(/^www\./, "").slice(0, 40);
  }
  var CHAVE = "mk6-origem-" + lp, org;
  try { org = sessionStorage.getItem(CHAVE); if (!org) { org = origem(); sessionStorage.setItem(CHAVE, org); } } catch (e) { org = origem(); }
  var disp = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || innerWidth < 768 ? "celular" : "computador";

  var enviados = {};
  function enviar(evento) {
    var agora = Date.now();
    if (enviados[evento] && agora - enviados[evento] < 3000) return; // clique duplo
    enviados[evento] = agora;
    var corpo = JSON.stringify({ action: "evento", lp: lp, evento: evento, origem: org, dispositivo: disp, pagina: location.pathname });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(API, new Blob([corpo], { type: "text/plain" }))) return;
    } catch (e) {}
    try { fetch(API, { method: "POST", mode: "no-cors", keepalive: true, headers: { "Content-Type": "text/plain" }, body: corpo }); } catch (e) {}
  }

  // visita: uma por sessão do navegador
  try {
    if (!sessionStorage.getItem("mk6-visita-" + lp)) { sessionStorage.setItem("mk6-visita-" + lp, "1"); enviar("visita"); }
  } catch (e) { enviar("visita"); }

  var ZAP = /(^|\/\/)(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com|whatsapp\.com\/send)/i;
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (a && ZAP.test(a.href)) enviar("whatsapp");
  }, true);
  // formulários e botões que abrem o WhatsApp por JavaScript
  var abrir = window.open;
  window.open = function (url) {
    if (url && ZAP.test(String(url))) enviar("whatsapp");
    return abrir.apply(window, arguments);
  };
  document.addEventListener("submit", function () { enviar("formulario"); }, true);
})();
