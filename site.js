// ORION CLIPS — comportamento compartilhado das paginas do site:
// links de WhatsApp e video de demonstracao. A live das aulas,
// agenda e gravacoes ficam na area do cliente (conta) e so
// sao montadas quando o conta.js confirma plano ativo/teste,
// via montarAulasAoVivo(). Tudo vem do config.js.
"use strict";

// Endereco limpo: link antigo com .html perde a extensao na barra.
if (/\.html$/.test(location.pathname)) {
  history.replaceState(null, "", location.pathname
    .replace(/index\.html$/, "").replace(/\.html$/, "")
    + location.search + location.hash);
}

// Indicacao de parceiro (1.0.41): ?ref=CODIGO fica guardado por 30
// dias (ultima indicacao valida) e conta um clique no servidor.
(function () {
  try {
    var ref = new URLSearchParams(location.search).get("ref");
    if (ref) {
      var codigo = ref.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "")
        .slice(0, 32);
      if (codigo) {
        localStorage.setItem("orion_ref", codigo);
        localStorage.setItem("orion_ref_em", String(Date.now()));
        var cfg = window.ORION_CONFIG || {};
        if (cfg.SUPABASE_URL) {
          fetch(String(cfg.SUPABASE_URL).replace(/\/+$/, "") +
            "/functions/v1/parceiros", {
              method: "POST",
              headers: { "apikey": cfg.SUPABASE_CHAVE || "",
                "Content-Type": "application/json" },
              body: JSON.stringify({ acao: "clique", codigo: codigo })
            }).catch(function () {});
        }
      }
    }
    var guardadoEm = Number(localStorage.getItem("orion_ref_em") || 0);
    if (guardadoEm && Date.now() - guardadoEm > 30 * 86400 * 1000) {
      localStorage.removeItem("orion_ref");
      localStorage.removeItem("orion_ref_em");
    }
  } catch (e) { /* indicacao nunca trava a pagina */ }
})();


(function () {
  var CFG = (typeof window !== "undefined" && window.ORION_CONFIG) || {};

  function $(id) { return document.getElementById(id); }

  // ---------- WhatsApp ----------
  // Numero placeholder (so zeros) nao abre conversa: avisa na tela.
  function whatsappConfigurado() {
    var n = String(CFG.WHATSAPP_NUMERO || "").replace(/\D/g, "");
    return n.length >= 12 && !/^0+$/.test(n.slice(2));
  }
  function linkWhatsapp() {
    var n = String(CFG.WHATSAPP_NUMERO || "").replace(/\D/g, "");
    var texto = encodeURIComponent(CFG.WHATSAPP_MENSAGEM ||
      "Olá! Quero saber mais sobre o ORION CLIPS.");
    return "https://wa.me/" + n + "?text=" + texto;
  }
  function ligarWhatsapp() {
    var links = document.querySelectorAll("[data-whatsapp]");
    Array.prototype.forEach.call(links, function (a) {
      if (whatsappConfigurado()) {
        a.href = linkWhatsapp();
        a.target = "_blank";
        a.rel = "noopener";
      } else {
        // Sem numero real configurado, o botao nao aparece:
        // nada de placeholder clicavel no site.
        a.hidden = true;
        var wrap = a.closest("[data-whatsapp-wrap]");
        if (wrap) wrap.hidden = true;
      }
    });
  }

  // ---------- video incorporado (YouTube / Vimeo / mp4) ----------
  function idYoutube(url) {
    if (!url) return "";
    var u = String(url).trim();
    var m = u.match(/(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (m) return m[1];
    if (/^[A-Za-z0-9_-]{11}$/.test(u)) return u; // colaram so o codigo
    return "";
  }
  function urlEmbedVideo(url) {
    var u = String(url || "").trim();
    if (!u) return "";
    var yt = idYoutube(u);
    if (yt) return "https://www.youtube-nocookie.com/embed/" + yt + "?rel=0";
    var vimeo = u.match(/vimeo\.com\/(\d+)/);
    if (vimeo) return "https://player.vimeo.com/video/" + vimeo[1];
    return "";
  }
  function montarVideo(caixa, url, titulo) {
    if (!caixa) return false;
    var u = String(url || "").trim();
    if (!u) return false;
    caixa.innerHTML = "";
    if (/\.mp4($|\?)/i.test(u)) {
      var video = document.createElement("video");
      video.src = u;
      video.controls = true;
      video.preload = "metadata";
      video.setAttribute("aria-label", titulo || "Video");
      caixa.appendChild(video);
      return true;
    }
    var embed = urlEmbedVideo(u);
    if (!embed) return false;
    var iframe = document.createElement("iframe");
    iframe.src = embed;
    iframe.title = titulo || "Video";
    iframe.allow = "accelerometer; autoplay; encrypted-media; picture-in-picture";
    iframe.allowFullscreen = true;
    iframe.loading = "lazy";
    caixa.appendChild(iframe);
    return true;
  }
  function ligarVideoDemo() {
    var caixa = $("video-demo");
    if (!caixa) return;
    // Sem VIDEO_DEMO_URL, nenhuma caixa de video aparece (a prova
    // visual da inicial e a ilustracao do programa).
    if (montarVideo(caixa, CFG.VIDEO_DEMO_URL,
        "Demonstração do ORION CLIPS")) caixa.hidden = false;
  }

  // ---------- live incorporada (aulas na conta do cliente) ----------
  function canalTwitch() {
    var c = String(CFG.CANAL_TWITCH || "").trim();
    var m = c.match(/twitch\.tv\/([A-Za-z0-9_]+)/i);
    if (m) return m[1];
    return c.replace(/^@/, "");
  }
  function canalYoutubeId() {
    var c = String(CFG.CANAL_YOUTUBE || "").trim();
    var m = c.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]+)/i);
    if (m) return m[1];
    if (/^UC[A-Za-z0-9_-]{10,}$/.test(c)) return c;
    return "";
  }
  function linkCanalYoutube() {
    var c = String(CFG.CANAL_YOUTUBE || "").trim();
    if (!c) return "";
    if (/^https?:\/\//i.test(c)) return c;
    if (c.charAt(0) === "@") return "https://www.youtube.com/" + c;
    if (/^UC/.test(c)) return "https://www.youtube.com/channel/" + c;
    return "https://www.youtube.com/@" + c;
  }
  function montarLive() {
    var caixa = $("live-incorporada");
    if (!caixa) return;
    var plataforma = String(CFG.LIVE_PLATAFORMA || "youtube").toLowerCase();
    var iframe = null;

    if (plataforma === "twitch" && canalTwitch()) {
      iframe = document.createElement("iframe");
      // A Twitch exige o dominio da pagina no parametro "parent".
      var pai = (typeof location !== "undefined" && location.hostname) || "localhost";
      iframe.src = "https://player.twitch.tv/?channel=" +
        encodeURIComponent(canalTwitch()) + "&parent=" + encodeURIComponent(pai);
      iframe.title = "Transmissão ao vivo na Twitch";
    } else if (CFG.LIVE_YOUTUBE_VIDEO_URL && idYoutube(CFG.LIVE_YOUTUBE_VIDEO_URL)) {
      montarVideo(caixa, CFG.LIVE_YOUTUBE_VIDEO_URL, "Transmissão ao vivo no YouTube");
      return;
    } else if (canalYoutubeId()) {
      iframe = document.createElement("iframe");
      iframe.src = "https://www.youtube.com/embed/live_stream?channel=" +
        encodeURIComponent(canalYoutubeId());
      iframe.title = "Transmissão ao vivo no YouTube";
    } else if (canalTwitch()) {
      // Sem canal do YouTube incorporavel, usa a Twitch se houver.
      var pai2 = (typeof location !== "undefined" && location.hostname) || "localhost";
      iframe = document.createElement("iframe");
      iframe.src = "https://player.twitch.tv/?channel=" +
        encodeURIComponent(canalTwitch()) + "&parent=" + encodeURIComponent(pai2);
      iframe.title = "Transmissão ao vivo na Twitch";
    }

    if (iframe) {
      iframe.allow = "accelerometer; autoplay; encrypted-media; picture-in-picture";
      iframe.allowFullscreen = true;
      caixa.innerHTML = "";
      caixa.appendChild(iframe);
    }
    // Sem canal configurado, fica o aviso "em breve" que ja esta no HTML.

    // Botoes "assistir no canal" so aparecem com canal preenchido.
    var btnYt = $("assistir-youtube");
    if (btnYt && linkCanalYoutube()) {
      btnYt.href = linkCanalYoutube();
      btnYt.hidden = false;
    }
    var btnTw = $("assistir-twitch");
    if (btnTw && canalTwitch()) {
      btnTw.href = "https://www.twitch.tv/" + canalTwitch();
      btnTw.hidden = false;
    }
  }

  // ---------- agenda e gravacoes (aulas na conta) ----------
  function preencherAgenda() {
    var agenda = CFG.AGENDA_LIVES || {};
    [["ensino", "agenda-ensino"], ["demonstracao", "agenda-demonstracao"]]
      .forEach(function (par) {
        var dados = agenda[par[0]];
        var caixa = $(par[1]);
        if (!dados || !caixa) return;
        var titulo = caixa.querySelector("[data-agenda-titulo]");
        var quando = caixa.querySelector("[data-agenda-quando]");
        var descricao = caixa.querySelector("[data-agenda-descricao]");
        if (titulo && dados.titulo) titulo.textContent = dados.titulo;
        if (quando) {
          quando.textContent = [dados.dias, dados.horario]
            .filter(Boolean).join(" · ") ||
            "Horário confirmado aqui no painel";
        }
        if (descricao && dados.descricao) descricao.textContent = dados.descricao;
      });
  }
  function formatarData(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso || "");
    return m[3] + "/" + m[2] + "/" + m[1];
  }
  function preencherGravacoes() {
    var grade = $("gravacoes");
    var vazio = $("gravacoes-vazio");
    if (!grade) return;
    var lista = Array.isArray(CFG.GRAVACOES) ? CFG.GRAVACOES : [];
    lista = lista.filter(function (g) { return g && g.url; });
    if (!lista.length) {
      grade.hidden = true;
      if (vazio) vazio.hidden = false;
      return;
    }
    if (vazio) vazio.hidden = true;
    grade.innerHTML = "";
    lista.forEach(function (g) {
      var a = document.createElement("a");
      a.className = "cartao gravacao";
      a.href = g.url;
      a.target = "_blank";
      a.rel = "noopener";
      var data = document.createElement("div");
      data.className = "data";
      data.textContent = formatarData(g.data);
      var titulo = document.createElement("h3");
      titulo.textContent = g.titulo || "Gravação da live";
      var assistir = document.createElement("span");
      assistir.className = "assistir";
      assistir.textContent = "▶ Assistir à gravação";
      a.appendChild(data);
      a.appendChild(titulo);
      a.appendChild(assistir);
      grade.appendChild(a);
    });
  }

  // ---------- preco/textos vindos do config ----------
  function preencherTextos() {
    var precos = document.querySelectorAll("[data-plano-preco]");
    Array.prototype.forEach.call(precos, function (el) {
      if (CFG.PLANO_PRECO_TEXTO) el.textContent = CFG.PLANO_PRECO_TEXTO;
    });
    var anos = document.querySelectorAll("[data-ano]");
    Array.prototype.forEach.call(anos, function (el) {
      el.textContent = String(new Date().getFullYear());
    });
  }

  var aulasMontadas = false;
  function montarAulasAoVivo() {
    if (aulasMontadas) return;
    aulasMontadas = true;
    montarLive();
    preencherAgenda();
    preencherGravacoes();
  }

  // Revelacao suave ao rolar (leve: IntersectionObserver, uma vez so).
  function ligarRevelacao() {
    var alvos = document.querySelectorAll(
      "section .cartao, section h2, .video-caixa");
    if (!("IntersectionObserver" in window) ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return; // sem efeito: tudo visivel, nada pesa
    }
    var observador = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add("visivel");
          observador.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });
    Array.prototype.forEach.call(alvos, function (el) {
      el.classList.add("revelar");
      observador.observe(el);
    });
  }

  // Fundo em movimento (1.0.45): parallax leve ao rolar e ao mover
  // o mouse, so com variaveis CSS + requestAnimationFrame. Sem
  // biblioteca. Quem pede reduzir movimento fica com tudo parado
  // e o video do celular nao toca sozinho (fica a capa).
  function ligarParallax() {
    var hero = document.querySelector(".hero");
    if (!hero) return;
    var video = hero.querySelector(".celular-video");
    var reduzir = window.matchMedia(
      "(prefers-reduced-motion: reduce)").matches;
    if (reduzir) {
      if (video) { video.removeAttribute("autoplay"); video.pause(); }
      return;
    }
    var mx = 0, my = 0, rolagem = 0, agendado = false;
    function aplicar() {
      agendado = false;
      hero.style.setProperty("--mx", mx.toFixed(3));
      hero.style.setProperty("--my", my.toFixed(3));
      hero.style.setProperty("--rolagem", String(Math.round(rolagem)));
    }
    function agendar() {
      if (!agendado) { agendado = true; requestAnimationFrame(aplicar); }
    }
    // Hover fino (codigo do Claude avaliado): parallax do mouse so
    // em aparelho com hover e ponteiro fino; no celular fica so o
    // movimento ao rolar. Texto nunca se move: so fundo e celular.
    var hoverFino = window.matchMedia(
      "(hover: hover) and (pointer: fine)").matches;
    if (hoverFino) hero.addEventListener("pointermove", function (e) {
      if (e.pointerType && e.pointerType !== "mouse") return;
      var r = hero.getBoundingClientRect();
      mx = ((e.clientX - r.left) / Math.max(r.width, 1) - .5) * 2;
      my = ((e.clientY - r.top) / Math.max(r.height, 1) - .5) * 2;
      agendar();
    }, { passive: true });
    if (hoverFino) hero.addEventListener("pointerleave", function () {
      mx = 0; my = 0; agendar();
    }, { passive: true });
    window.addEventListener("scroll", function () {
      rolagem = Math.min(window.scrollY || 0, 900);
      agendar();
    }, { passive: true });
    rolagem = Math.min(window.scrollY || 0, 900);
    agendar();
  }

  function iniciar() {
    ligarWhatsapp();
    ligarParallax();
    ligarRevelacao();
    ligarVideoDemo();
    preencherTextos();
    // Sem secao de aulas na pagina, nada a montar; com secao
    // (conta), quem chama e o conta.js apos confirmar o plano.
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", iniciar);
    } else {
      iniciar();
    }
  }

  // Exportado so para teste automatizado (node); no navegador nao faz nada.
  var api = {
    idYoutube: idYoutube,
    urlEmbedVideo: urlEmbedVideo,
    canalTwitch: canalTwitch,
    canalYoutubeId: canalYoutubeId,
    linkCanalYoutube: linkCanalYoutube,
    whatsappConfigurado: whatsappConfigurado,
    formatarData: formatarData,
    montarAulasAoVivo: montarAulasAoVivo
  };
  if (typeof window !== "undefined") window.ORION_SITE = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

// "Roda no meu PC?" (1.0.39): confere o que o navegador consegue ver
// deste computador, antes de comprar. Honesto: nao ve placa de video
// nem disco livre, e diz isso na tela.
(function () {
  var botao = document.getElementById("botao-roda-pc");
  var caixa = document.getElementById("resultado-roda-pc");
  if (!botao || !caixa) return;
  function linha(ok, texto) {
    var p = document.createElement("p");
    p.style.margin = "6px 0";
    p.textContent = (ok === true ? "✅ " : ok === false ? "❌ " : "⚠️ ") + texto;
    caixa.appendChild(p);
  }
  botao.addEventListener("click", async function () {
    caixa.innerHTML = "";
    var ua = navigator.userAgent || "";
    var plataforma = "";
    var arquitetura = "";
    try {
      if (navigator.userAgentData &&
          navigator.userAgentData.getHighEntropyValues) {
        var dados = await navigator.userAgentData.getHighEntropyValues(
          ["platform", "platformVersion", "architecture", "bitness"]);
        plataforma = dados.platform || "";
        arquitetura = (dados.architecture || "") + " " + (dados.bitness || "");
        var versaoWin = parseInt(dados.platformVersion || "0", 10);
        if (/windows/i.test(plataforma)) {
          linha(true, "Sistema: Windows " +
            (versaoWin >= 13 ? "11" : "10") +
            (arquitetura.trim() ? " (" + arquitetura.trim() + " bits)" : "") +
            " — é o sistema do ORION.");
        }
      }
    } catch (e) { /* segue pelo userAgent comum */ }
    var ehWindows = /windows/i.test(plataforma) || /Windows NT/i.test(ua);
    var ehCelular = /Android|iPhone|iPad/i.test(ua);
    if (!plataforma) {
      if (ehWindows) {
        linha(true, "Sistema: Windows — é o sistema do ORION " +
          "(precisa ser Windows 10 ou 11, 64 bits).");
      } else if (ehCelular) {
        linha(false, "Você está no celular/tablet. O ORION roda no " +
          "computador Windows — abra esta página no seu PC para conferir.");
      } else {
        linha(false, "Sistema: não parece Windows. Hoje o ORION roda " +
          "só no Windows 10 ou 11 (64 bits).");
      }
    }
    var nucleos = navigator.hardwareConcurrency || 0;
    if (nucleos) {
      linha(nucleos >= 4 ? true : null,
        "Processador: " + nucleos + " núcleos vistos pelo navegador" +
        (nucleos >= 4 ? " — bom para gravar e cortar."
          : " — dá para usar, mas os cortes podem demorar mais; " +
            "a IA leve ajuda nesses casos."));
    }
    var memoria = navigator.deviceMemory || 0;
    if (memoria) {
      linha(memoria >= 4 ? true : null,
        "Memória (aproximada pelo navegador): " + memoria + " GB" +
        (memoria >= 8 ? " — confortável."
          : memoria >= 4 ? " — funciona, fechando o que não usa."
          : " — apertada; feche outros programas ao usar."));
    } else {
      linha(null, "Memória: o navegador não informa. O ORION se " +
        "adapta a PC mais fraco com a IA leve.");
    }
    linha(null, "Disco livre: confira se tem pelo menos 8 GB livres " +
      "para gravar as lives (o navegador não vê isso).");
    var veredito = document.createElement("p");
    veredito.style.cssText = "font-weight:700;margin-top:12px";
    veredito.textContent = ehWindows
      ? "Pelos sinais daqui, o ORION roda neste PC. 🎉"
      : "Neste aparelho o ORION não roda — ele é para computador Windows.";
    caixa.appendChild(veredito);
  });
})();
