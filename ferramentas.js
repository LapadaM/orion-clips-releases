// ORION CLIPS — ferramentas do painel do cliente (conta.html).
// So aparecem com plano ativo/teste (conta.js libera a secao).
// A analise de canal usa a IA com a chave GRATUITA do proprio
// cliente (Gemini ou Groq), guardada so neste navegador e enviada
// so para o provedor escolhido. Sem chave, essa ferramenta avisa
// e o resto continua funcionando. Nada aqui usa chave do Pedro.
"use strict";

(function () {
  var CFG = (typeof window !== "undefined" && window.ORION_CONFIG) || {};
  function $(id) { return document.getElementById(id); }
  function guardar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) {}
  }
  function ler(chave, padrao) {
    try {
      var v = localStorage.getItem(chave);
      return v ? JSON.parse(v) : padrao;
    } catch (e) { return padrao; }
  }
  function aviso(id, texto, tipo) {
    var el = $(id);
    if (!el) return;
    el.textContent = texto || "";
    el.className = "aviso" + (texto ? " " + (tipo || "erro") : "");
  }

  // ---------- chave de IA do cliente ----------
  function chaveIA() { return ler("orion_chave_ia", null); }
  function ligarChaveIA() {
    var salvo = chaveIA();
    if (salvo && salvo.chave) {
      $("ia-provedor").value = salvo.provedor || "gemini";
      $("ia-chave").value = salvo.chave;
      aviso("aviso-ia", "Sua chave está guardada neste navegador. " +
        "Ela nunca é enviada para o ORION, só para o provedor da IA.", "ok");
    }
    $("botao-salvar-ia").addEventListener("click", function () {
      var chave = $("ia-chave").value.trim();
      if (!chave) {
        aviso("aviso-ia", "Cole sua chave gratuita do Gemini ou do Groq " +
          "para usar a análise de canal. Sem chave, o resto do painel " +
          "continua funcionando normalmente.", "info");
        return;
      }
      guardar("orion_chave_ia",
        { provedor: $("ia-provedor").value, chave: chave });
      aviso("aviso-ia", "Chave guardada neste navegador. Já pode " +
        "analisar seu canal aqui embaixo.", "ok");
    });
    $("botao-apagar-ia").addEventListener("click", function () {
      try { localStorage.removeItem("orion_chave_ia"); } catch (e) {}
      $("ia-chave").value = "";
      aviso("aviso-ia", "Chave apagada deste navegador.", "ok");
    });
  }

  async function perguntarIA(prompt) {
    var salvo = chaveIA();
    if (!salvo || !salvo.chave) {
      throw new Error("Conecte sua chave gratuita do Gemini ou do Groq " +
        "aqui em cima para usar a análise de canal. O resto do painel " +
        "funciona sem chave.");
    }
    var resp, dados;
    try {
      if (salvo.provedor === "groq") {
        resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json",
                     "Authorization": "Bearer " + salvo.chave },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [{ role: "user", content: prompt }]
          })
        });
        dados = await resp.json().catch(function () { return {}; });
        if (!resp.ok) throw new Error("provedor");
        return dados.choices[0].message.content;
      }
      resp = await fetch("https://generativelanguage.googleapis.com/v1beta/" +
        "models/gemini-2.0-flash:generateContent?key=" +
        encodeURIComponent(salvo.chave), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      dados = await resp.json().catch(function () { return {}; });
      if (!resp.ok) throw new Error("provedor");
      return dados.candidates[0].content.parts
        .map(function (p) { return p.text || ""; }).join("");
    } catch (e) {
      if (e.message && e.message.indexOf("Conecte") === 0) throw e;
      throw new Error("A IA não respondeu agora. Confira se a chave está " +
        "certa e tente de novo em instantes.");
    }
  }

  // ---------- 1. analise de canal ----------
  function ligarAnalise() {
    $("botao-analisar").addEventListener("click", async function () {
      var canal = $("analise-canal").value.trim();
      var rede = $("analise-rede").value;
      var nicho = $("analise-nicho").value.trim();
      if (!canal) {
        aviso("aviso-analise", "Escreva o nome ou link do canal.");
        return;
      }
      var botao = $("botao-analisar");
      botao.disabled = true;
      botao.textContent = "Analisando…";
      aviso("aviso-analise", "");
      try {
        var texto = await perguntarIA(
          "Você é um consultor de canais de cortes de lives em português " +
          "brasileiro. Analise o canal \"" + canal + "\" na rede " + rede +
          (nicho ? ", do nicho " + nicho : "") +
          ". Não invente números nem métricas que você não tem. Dê: " +
          "1) leitura do posicionamento pelo nome/nicho; 2) tipos de " +
          "corte com mais chance de performar; 3) ideias de título e " +
          "capa; 4) rotina semanal sugerida usando um bot de cortes; " +
          "5) três melhorias rápidas. Seja direto e prático.");
        $("resultado-analise").textContent = texto;
        $("resultado-analise").hidden = false;
      } catch (e) {
        aviso("aviso-analise", e.message);
      } finally {
        botao.disabled = false;
        botao.textContent = "Analisar meu canal";
      }
    });
  }

  // ---------- 3. melhor horario para postar ----------
  var HORARIOS = {
    tiktok: [["Segunda a sexta", "12h, 18h e 21h"],
             ["Sábado e domingo", "11h, 16h e 20h"]],
    youtube: [["Segunda a sexta", "12h e 19h"],
              ["Sábado e domingo", "10h e 17h"]],
    instagram: [["Segunda a sexta", "12h, 18h e 21h"],
                ["Sábado e domingo", "11h e 19h"]],
    kwai: [["Segunda a sexta", "12h, 19h e 22h"],
           ["Sábado e domingo", "11h, 17h e 21h"]],
    facebook: [["Segunda a sexta", "13h e 20h"],
               ["Sábado e domingo", "11h e 19h"]],
    x: [["Segunda a sexta", "9h, 12h e 20h"],
        ["Sábado e domingo", "11h e 18h"]]
  };
  function ligarHorario() {
    $("botao-horario").addEventListener("click", function () {
      var rede = $("horario-rede").value;
      var linhas = HORARIOS[rede] || HORARIOS.tiktok;
      $("resultado-horario").innerHTML = "";
      linhas.forEach(function (l) {
        var p = document.createElement("p");
        p.innerHTML = "<b></b>: ";
        p.querySelector("b").textContent = l[0];
        p.appendChild(document.createTextNode(l[1] +
          " (horário de Brasília)"));
        $("resultado-horario").appendChild(p);
      });
      var dica = document.createElement("p");
      dica.className = "muda";
      dica.textContent = "Comece por esses horários, poste com o " +
        "intervalo do ORION e compare em Resultados dos cortes: " +
        "o melhor horário da sua conta aparece nos seus números.";
      $("resultado-horario").appendChild(dica);
      $("resultado-horario").hidden = false;
    });
  }

  // ---------- 4. resultados dos cortes ----------
  function resultados() { return ler("orion_resultados", []); }
  function desenharResultados() {
    var lista = resultados();
    var caixa = $("lista-resultados");
    caixa.innerHTML = "";
    if (!lista.length) {
      caixa.innerHTML = "<p class='muda'>Nenhum resultado registrado " +
        "ainda. Depois de postar, anote aqui as visualizações para " +
        "descobrir o que funciona na sua conta.</p>";
      return;
    }
    var totalViews = 0, melhor = null;
    lista.forEach(function (r) {
      totalViews += Number(r.views) || 0;
      if (!melhor || (Number(r.views) || 0) > (Number(melhor.views) || 0)) {
        melhor = r;
      }
      var p = document.createElement("p");
      var eng = (Number(r.curtidas) || 0) + (Number(r.comentarios) || 0) +
        (Number(r.compartilhamentos) || 0);
      p.textContent = r.titulo + " · " + r.rede + " · " +
        (Number(r.views) || 0).toLocaleString("pt-BR") +
        " visualizações · " + eng.toLocaleString("pt-BR") + " interações";
      caixa.appendChild(p);
    });
    var resumo = document.createElement("p");
    resumo.innerHTML = "<b>Total:</b> " +
      totalViews.toLocaleString("pt-BR") + " visualizações em " +
      lista.length + " corte(s). <b>Melhor corte:</b> ";
    resumo.appendChild(document.createTextNode(melhor.titulo));
    caixa.appendChild(resumo);
  }
  function ligarResultados() {
    desenharResultados();
    $("botao-resultado").addEventListener("click", function () {
      var titulo = $("resultado-titulo").value.trim();
      if (!titulo) {
        aviso("aviso-resultados", "Escreva o título do corte.");
        return;
      }
      var lista = resultados();
      lista.push({
        titulo: titulo, rede: $("resultado-rede").value,
        views: Number($("resultado-views").value) || 0,
        curtidas: Number($("resultado-curtidas").value) || 0,
        comentarios: Number($("resultado-comentarios").value) || 0,
        compartilhamentos: Number($("resultado-compartilhamentos").value) || 0
      });
      guardar("orion_resultados", lista);
      desenharResultados();
      aviso("aviso-resultados", "Resultado registrado neste navegador.", "ok");
    });
  }

  // ---------- 5. diagnostico do programa ----------
  function ligarDiagnostico() {
    $("botao-diagnostico").addEventListener("click", async function () {
      var botao = $("botao-diagnostico");
      botao.disabled = true;
      botao.textContent = "Conferindo…";
      var linhas = [];
      linhas.push("Navegador: " + navigator.userAgent);
      linhas.push("Tela: " + screen.width + "x" + screen.height);
      linhas.push("Internet do navegador: " +
        (navigator.onLine ? "conectado" : "sem conexão"));
      var inicio = Date.now();
      try {
        var resp = await fetch(String(CFG.SUPABASE_URL || "") +
          "/auth/v1/health", { headers: { apikey: CFG.SUPABASE_CHAVE || "" } });
        linhas.push("Servidor da conta: respondeu em " +
          (Date.now() - inicio) + " ms (código " + resp.status + ")");
      } catch (e) {
        linhas.push("Servidor da conta: não respondeu agora. Confira " +
          "sua internet e tente de novo.");
      }
      linhas.push("Programa no PC: se ele não abrir, feche pelo " +
        "Gerenciador de Tarefas e abra de novo esperando 30 segundos. " +
        "Se continuar, mande o arquivo orion_app.log da pasta " +
        "%LOCALAPPDATA%\\ORION CLIPS\\logs para o suporte no WhatsApp.");
      var caixa = $("resultado-diagnostico");
      caixa.textContent = linhas.join("\n");
      caixa.hidden = false;
      botao.disabled = false;
      botao.textContent = "Rodar diagnóstico";
    });
    $("botao-copiar-diagnostico").addEventListener("click", function () {
      var texto = $("resultado-diagnostico").textContent;
      if (texto && navigator.clipboard) {
        navigator.clipboard.writeText(texto);
        aviso("aviso-diagnostico", "Diagnóstico copiado. Cole na " +
          "conversa com o suporte se precisar.", "ok");
      }
    });
  }

  function iniciar() {
    if (!$("ferramentas-cliente")) return;
    ligarChaveIA();
    ligarAnalise();
    ligarHorario();
    ligarResultados();
    ligarDiagnostico();
  }
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", iniciar);
    } else { iniciar(); }
  }
  var api = { HORARIOS: HORARIOS };
  if (typeof window !== "undefined") window.ORION_FERRAMENTAS = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
