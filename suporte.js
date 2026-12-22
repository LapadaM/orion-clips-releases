// ORION CLIPS — Assistencia no painel do cliente (1.0.39).
// Reportar problema + chat com o atendimento (Pedro, Muse e outros
// agentes de plantao). Usa a mesma sessao da pagina Minha conta e a
// Edge Function "suporte". So relato + tela: nunca senha, video ou
// arquivo do cliente. Erro cru nunca aparece: tudo em portugues simples.
"use strict";

(function () {
  var CFG = (typeof window !== "undefined" && window.ORION_CONFIG) || {};
  var SUPABASE_URL = String(CFG.SUPABASE_URL || "").replace(/\/+$/, "");
  var SUPABASE_CHAVE = String(CFG.SUPABASE_CHAVE || "");
  var CHAVE_SESSAO = "orion_site_sessao";
  var atual = null;
  var relogio = null;

  function $(id) { return document.getElementById(id); }
  if (!$("assistencia-cliente")) return;
  if (CFG.HORARIO_ATUALIZACAO_DIARIA && $("assistencia-horario")) {
    $("assistencia-horario").textContent = CFG.HORARIO_ATUALIZACAO_DIARIA;
  }

  function sessao() {
    try {
      var s = JSON.parse(localStorage.getItem(CHAVE_SESSAO) || "null");
      return (s && s.access_token) ? s : null;
    } catch (e) { return null; }
  }

  async function chamar(corpo) {
    var s = sessao();
    if (!s) {
      return { ok: false, mensagem: "Entre com sua conta para falar " +
        "com a assistência." };
    }
    var resp;
    try {
      resp = await fetch(SUPABASE_URL + "/functions/v1/suporte", {
        method: "POST",
        headers: {
          "apikey": SUPABASE_CHAVE,
          "Content-Type": "application/json",
          "Authorization": "Bearer " + s.access_token
        },
        body: JSON.stringify(corpo)
      });
    } catch (e) {
      return { ok: false, mensagem: "Não consegui falar com a " +
        "assistência agora. Confira sua internet e tente de novo." };
    }
    var dados = {};
    try { dados = await resp.json(); } catch (e) { dados = {}; }
    if (!dados.ok && !dados.mensagem) {
      dados.mensagem = resp.status === 401
        ? "Sua sessão expirou. Recarregue a página e entre de novo."
        : "Não consegui falar com a assistência agora. Tente de novo " +
          "em instantes.";
    }
    return dados;
  }

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function quando(iso) {
    try { return new Date(iso).toLocaleString("pt-BR"); }
    catch (e) { return ""; }
  }
  function estadoTxt(c) {
    if (c.status === "resolvido") return "Resolvido";
    if (c.assumido_por) {
      return c.assumido_por + " iniciou a assistência nesta conversa";
    }
    return "Aguardando atendimento";
  }
  function aviso(id, texto, ok) {
    var caixa = $(id);
    if (!caixa) return;
    caixa.textContent = texto || "";
    caixa.className = "aviso" + (texto ? (ok ? " ok" : " erro") : "");
    caixa.style.display = texto ? "block" : "none";
  }

  async function listar() {
    var caixa = $("assistencia-chamados");
    var d = await chamar({ acao: "listar" });
    caixa.innerHTML = "";
    if (!d.ok) {
      caixa.appendChild(el("p", "muda", d.mensagem));
      return;
    }
    var statusEl = $("status-assistencia");
    if (statusEl) {
      var abertas = d.chamados.filter(function (c) {
        return c.status !== "resolvido";
      }).length;
      statusEl.textContent = abertas
        ? abertas + " conversa(s) em andamento"
        : "nenhuma conversa aberta";
    }
    if (!d.chamados.length) {
      caixa.appendChild(el("p", "muda",
        "Nenhuma conversa ainda. Se algo der errado, reporte acima."));
      return;
    }
    d.chamados.forEach(function (c) {
      var b = el("button", "botao secundario",
        c.assunto + " — " + estadoTxt(c));
      b.type = "button";
      b.style.display = "block";
      b.style.margin = "6px 0";
      b.style.textAlign = "left";
      b.onclick = function () { abrir(c); };
      caixa.appendChild(b);
    });
  }

  async function abrir(c) {
    atual = c;
    $("assistencia-conversa").hidden = false;
    $("assistencia-conversa-titulo").textContent = c.assunto;
    await mensagens();
    if (relogio) clearInterval(relogio);
    relogio = setInterval(function () {
      if (!document.hidden) mensagens();
    }, 15000);
  }

  async function mensagens() {
    if (!atual) return;
    var d = await chamar({ acao: "mensagens", chamado_id: atual.id });
    if (!d.ok) return;
    atual = d.chamado;
    $("assistencia-conversa-estado").textContent =
      estadoTxt(atual) + (atual.previsao ? " · " + atual.previsao : "");
    var caixa = $("assistencia-mensagens");
    caixa.innerHTML = "";
    d.mensagens.forEach(function (m) {
      var minha = m.autor === "cliente";
      var bolha = el("div");
      bolha.style.cssText =
        "max-width:85%;padding:9px 12px;border-radius:12px;" +
        "white-space:pre-wrap;" + (minha
          ? "align-self:flex-end;background:var(--primaria,#075BFF);color:#fff"
          : "align-self:flex-start;background:var(--card2,#10244F)");
      bolha.appendChild(el("b", null,
        m.diagnostico ? "📋 Diagnóstico do programa" : minha ? "Você" : (m.autor_nome || "Assistência ORION")));
      if (m.diagnostico) {
        var det = el("details");
        det.appendChild(el("summary", null,
          "Ver diagnóstico (apagado sozinho em 7 dias)"));
        det.appendChild(el("div", null, m.texto));
        bolha.appendChild(det);
      } else {
        bolha.appendChild(el("div", null, m.texto));
      }
      bolha.appendChild(el("small", "muda", quando(m.criado_em)));
      caixa.appendChild(bolha);
    });
    caixa.scrollTop = caixa.scrollHeight;
  }

  $("assistencia-enviar-relato").onclick = async function () {
    var texto = $("assistencia-relato").value.trim();
    if (!texto) {
      aviso("assistencia-aviso",
        "Conte o que aconteceu para a gente poder ajudar.");
      return;
    }
    this.disabled = true;
    var d = await chamar({ acao: "abrir", texto: texto,
      tela: "Painel do cliente (site)", origem: "site" });
    aviso("assistencia-aviso", d.mensagem || "Relato enviado.", d.ok);
    if (d.ok) {
      $("assistencia-relato").value = "";
      await listar();
      if (d.chamado) abrir(d.chamado);
    }
    this.disabled = false;
  };

  $("assistencia-enviar-resposta").onclick = async function () {
    if (!atual) return;
    var texto = $("assistencia-resposta").value.trim();
    if (!texto) {
      aviso("assistencia-resposta-aviso",
        "Escreva a mensagem antes de enviar.");
      return;
    }
    this.disabled = true;
    var d = await chamar({ acao: "enviar", chamado_id: atual.id,
      texto: texto });
    if (d.ok) {
      $("assistencia-resposta").value = "";
      aviso("assistencia-resposta-aviso", "");
      await mensagens();
    } else {
      aviso("assistencia-resposta-aviso", d.mensagem);
    }
    this.disabled = false;
  };

  // So carrega quando a pessoa ja entrou (a secao fica dentro da conta).
  var tentativas = 0;
  (function esperarLogin() {
    if (sessao()) { listar(); return; }
    if (++tentativas < 60) setTimeout(esperarLogin, 2000);
  })();
})();
