/* ORION CLIPS — Assistente do site (balao "Falar com a ORION", 1.0.49)
   Instalado em index.html e conta.html com ?v=1.0.49, depois do config.js.
   Decisao do Pedro (22/12/2026): sem IA externa no balao e
   nenhuma chave para configurar. O balao responde na hora as duvidas
   simples pela base pronta abaixo e, para o resto, leva a pessoa para a
   Assistencia, onde quem responde e o assistente Orion (Muse Orion) na
   fila, com conta propria de assistente. Visitante sem conta: respostas
   prontas + criar conta ou Instagram/e-mail, sem promessa de resposta
   ao vivo no balao. */
(function () {
  var KB = [
    { k: ["preço","preco","valor","quanto custa","plano","assinatura","pagar","mensal"],
      a: "O Plano Fundador está em R$ 49,50/mês no lançamento (de R$ 149), com o preço travado enquanto você mantiver a assinatura. Quer que eu te leve para criar a conta?" },
    { k: ["erro","bug","travou","não funciona","problema","suporte","ajuda","diagnóstico","diagnostico"],
      a: "Me conta o que aconteceu: em qual tela travou e o que aparece? O caminho mais rápido é abrir um chamado na Assistência, aqui no painel ou no programa, e usar o botão de diagnóstico dentro da conversa — ele cai direto no chamado, e o assistente Orion responde por lá. Toca em \u201cFalar com o assistente Orion\u201d aqui embaixo que eu te levo. Se não conseguir abrir, chama no Instagram @orionclipsbr." },
    { k: ["como funciona","o que faz","o que é","para que serve"],
      a: "A ORION CLIPS monitora seu canal, percebe quando a live começa, grava e usa IA para separar os melhores momentos. Você recebe cortes verticais prontos para postar, com legenda e capa — e ainda tem editor completo e fila de publicação com confirmação de cada post." },
    { k: ["twitch","youtube","kick","tiktok","plataforma","onde funciona"],
      a: "Funciona com lives da Twitch, YouTube, Kick e TikTok." },
    { k: ["requisito","windows","computador","pc","instalar","instalação","baixar","download"],
      a: "É um programa para Windows 10 ou 11 (64 bits), com pelo menos 8 GB livres em disco. É 1 computador por conta. O download é liberado para quem tem plano/licença ativa." },
    { k: ["privacidade","seguro","vídeo sai","meus vídeos","dados","ia roda"],
      a: "O processamento dos cortes é local, no seu computador, por padrão. O que sai do PC é o que você manda publicar nas redes ou envia no suporte, como um diagnóstico." },
    { k: ["legenda","capa","vertical","editor","editar","publicar","postar","fila"],
      a: "Os cortes já saem verticais, com legenda e capa. Se quiser ajustar, tem editor completo. E a fila de publicação posta nas suas redes com a sua confirmação em cada post — nada é publicado sem você aprovar." },
    { k: ["celular","app","aprovar","aprovação","android","iphone","ios"],
      a: "Em casa, no mesmo Wi-Fi, o aplicativo no celular é completo para aprovar os cortes. Fora de casa, o caminho é pelo Telegram; a publicação pelo celular ainda é limitada/semiautomática." },
    { k: ["login","entrar","senha","não consigo entrar","google"],
      a: "Tenta entrar com o mesmo e-mail da sua conta. O login com Google ainda está em ajustes, então, se ele falhar, entra com e-mail e senha. Se continuar travado, chama no Instagram @orionclipsbr ou no e-mail orionclipsbr@gmail.com que a gente resolve." },
    { k: ["cancelar","cancelamento","reembolso","estorno"],
      a: "Na compra online, você tem até 7 dias para desistir, com análise e aprovação do pedido. Para cancelar ou pedir reembolso, chama a gente em orionclipsbr@gmail.com com o e-mail da sua conta." },
    { k: ["contato","falar","humano","atendimento","instagram","email","e-mail"],
      a: "Você fala com a gente no Instagram @orionclipsbr ou pelo e-mail orionclipsbr@gmail.com." },
    { k: ["oi","olá","ola","bom dia","boa tarde","boa noite"],
      a: "Oi! Sou o assistente da ORION CLIPS. Posso te explicar como funciona, preço, requisitos ou te ajudar com algum problema no programa. O que você precisa?" }
  ];
  var FALLBACK = "Boa pergunta — essa eu prefiro não chutar. Toca em \u201cFalar com o assistente Orion\u201d aqui embaixo: na Assistência, ele responde no seu chamado. Sem conta ainda? Chama no Instagram @orionclipsbr ou em orionclipsbr@gmail.com. E preço, como funciona ou requisitos eu respondo na hora por aqui.";

  var _zap = String((window.ORION_CONFIG || {}).WHATSAPP_NUMERO || "")
    .replace(/\D/g, "");
  var _temZap = _zap.length >= 12 && !/^0+$/.test(_zap.slice(2));
  var _baixoBtn = _temZap ? 86 : 20;
  var _baixoBox = _temZap ? 150 : 86;
  var css = ""
    + "#orion-assist-btn{position:fixed;right:20px;bottom:"+_baixoBtn+"px;display:block;visibility:visible;opacity:1;z-index:99999;background:linear-gradient(135deg,#00cdff,#006eff);color:#031224;border:0;border-radius:999px;padding:14px 20px;font:700 15px system-ui,sans-serif;cursor:pointer;box-shadow:0 10px 30px rgba(0,140,255,.45)}"
    + "#orion-assist{position:fixed;right:20px;bottom:"+_baixoBox+"px;z-index:99999;width:min(370px,calc(100vw - 32px));height:min(540px,calc(100vh - 170px));display:none;flex-direction:column;background:#0b1020;color:#eef4ff;border:1px solid rgba(0,205,255,.35);border-radius:20px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.55);font-family:system-ui,sans-serif}"
    + "#orion-assist header{padding:16px 18px;background:linear-gradient(135deg,#0d1b3e,#071026);border-bottom:1px solid rgba(0,205,255,.25)}"
    + "#orion-assist header b{font-size:16px;letter-spacing:.04em}#orion-assist header span{display:block;font-size:12.5px;color:#9fc7ea;margin-top:2px}"
    + "#orion-assist-msgs{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px}"
    + ".oa-msg{max-width:85%;padding:10px 13px;border-radius:16px;font-size:14.5px;line-height:1.45;white-space:pre-wrap}"
    + ".oa-bot{background:#13224a;align-self:flex-start;border-bottom-left-radius:4px}"
    + ".oa-user{background:linear-gradient(135deg,#00cdff,#006eff);color:#031224;font-weight:600;align-self:flex-end;border-bottom-right-radius:4px}"
    + "#orion-assist-chips{display:flex;flex-wrap:wrap;gap:8px;padding:0 16px 10px}"
    + ".oa-chip{background:transparent;color:#7fdcff;border:1px solid rgba(0,205,255,.5);border-radius:999px;padding:7px 12px;font-size:13px;cursor:pointer}"
    + "#orion-assist form{display:flex;gap:8px;padding:12px;border-top:1px solid rgba(0,205,255,.25)}"
    + "#orion-assist input{flex:1;background:#0e1834;color:#eef4ff;border:1px solid rgba(0,205,255,.3);border-radius:999px;padding:11px 15px;font-size:14.5px;outline:none}"
    + "#orion-assist form button{background:linear-gradient(135deg,#00cdff,#006eff);color:#031224;border:0;border-radius:999px;padding:0 18px;font-weight:700;cursor:pointer}";
  var style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);

  var btn = document.createElement("button");
  btn.id = "orion-assist-btn"; btn.textContent = "💬 Falar com a ORION";
  var box = document.createElement("section");
  box.id = "orion-assist";
  box.innerHTML = "<header><b>ORION CLIPS</b><span>Dúvidas rápidas aqui • na Assistência, o assistente Orion responde no chamado</span></header>"
    + "<div id='orion-assist-msgs'></div>"
    + "<div id='orion-assist-chips'></div>"
    + "<form><input placeholder='Pergunta aí…' autocomplete='off'><button>Enviar</button></form>";
  document.body.appendChild(btn); document.body.appendChild(box);

  var msgs = box.querySelector("#orion-assist-msgs");
  var chips = box.querySelector("#orion-assist-chips");
  var form = box.querySelector("form");
  var input = box.querySelector("input");
  var opened = false;

  function add(text, who) {
    var d = document.createElement("div");
    d.className = "oa-msg " + (who === "user" ? "oa-user" : "oa-bot");
    d.textContent = text; msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight;
  }
  function answer(q) {
    var t = q.toLowerCase();
    for (var i = 0; i < KB.length; i++)
      for (var j = 0; j < KB[i].k.length; j++)
        if (t.indexOf(KB[i].k[j]) !== -1) return KB[i].a;
    return FALLBACK;
  }
  function noPainelLogado() {
    var b = document.querySelector('[data-ir-secao="assistencia"]');
    return !!(b && b.offsetParent !== null &&
              document.getElementById("assistencia-cliente"));
  }
  function botaoNaConversa(rotulo, aoClicar) {
    var d = document.createElement("div");
    d.className = "oa-msg oa-bot";
    var b = document.createElement("button");
    b.className = "oa-chip"; b.textContent = rotulo;
    b.onclick = aoClicar;
    d.appendChild(b); msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
  }
  function falarComAssistenteOrion() {
    if (noPainelLogado()) {
      add("Na Assistência quem responde é o assistente Orion, no seu " +
          "chamado. Abre o chamado contando o que aconteceu e, se for " +
          "no programa, usa o botão de diagnóstico dentro da conversa.",
          "bot");
      botaoNaConversa("Abrir a Assistência", function () {
        box.style.display = "none";
        document.querySelector('[data-ir-secao="assistencia"]').click();
        var relato = document.getElementById("assistencia-relato");
        if (relato) {
          relato.scrollIntoView({ behavior: "smooth", block: "center" });
          setTimeout(function () { relato.focus(); }, 350);
        }
      });
    } else {
      add("Quem responde na Assistência é o assistente Orion, no " +
          "chamado de quem tem conta. Cria sua conta ou entra no " +
          "painel e abre o chamado por lá. Sem conta ainda, chama no " +
          "Instagram @orionclipsbr ou em orionclipsbr@gmail.com.", "bot");
      botaoNaConversa("Criar conta / entrar", function () {
        location.href = "conta";
      });
    }
  }
  function send(q) {
    if (!q.trim()) return;
    add(q, "user"); input.value = "";
    setTimeout(function () {
      if (q === "Falar com o assistente Orion") {
        falarComAssistenteOrion();
      } else {
        add(answer(q), "bot");
      }
    }, 300);
  }
  ["Como funciona?", "Quanto custa?", "Quais os requisitos?", "Falar com o assistente Orion"]
    .forEach(function (label) {
      var c = document.createElement("button");
      c.className = "oa-chip"; c.textContent = label;
      c.onclick = function () { send(label); };
      chips.appendChild(c);
    });
  btn.onclick = function () {
    var show = box.style.display !== "flex";
    box.style.display = show ? "flex" : "none";
    if (show && !opened) {
      opened = true;
      add("Oi! Sou o assistente da ORION CLIPS 🎬 Sua live vira cortes prontos para postar. Pergunta de preço, como funciona ou requisitos eu respondo na hora. Precisando de ajuda de verdade, toca em \u201cFalar com o assistente Orion\u201d que eu te levo para a Assistência.", "bot");
    }
    if (show) input.focus();
  };
  form.onsubmit = function (e) { e.preventDefault(); send(input.value); };
})();
