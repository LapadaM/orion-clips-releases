// ============================================================
// ORION CLIPS — configuracao do site de venda
// ------------------------------------------------------------
// Este e o UNICO arquivo que o Pedro precisa editar para trocar
// numero de WhatsApp, video de demonstracao, canais das aulas
// ao vivo dos clientes, agenda e gravacoes.
//
// ATENCAO: aqui so entra informacao PUBLICA. Nunca cole senha,
// chave secreta do servidor ou token neste arquivo: ele fica
// visivel para qualquer visitante do site.
// ============================================================
"use strict";

window.ORION_CONFIG = {

  // ---- Supabase (projeto orion-clips) -----------------------
  // URL publica do projeto e chave "publishable" (publica, pode
  // ficar no site). A chave secreta NUNCA entra aqui.
  SUPABASE_URL: "https://bfelyoqnpdiqovjytvse.supabase.co",
  SUPABASE_CHAVE: "sb_publishable_UYV1ZZq-gA_6vW2sxdoJEA_DyhkrP9A",

  // ---- WhatsApp de contato/vendas ---------------------------
  // TROCAR: colocar o numero real, so digitos, com codigo do
  // pais (55) + DDD + numero. Exemplo: "5511987654321".
  // Enquanto estiver com zeros, o botao avisa que o numero
  // ainda nao foi configurado em vez de abrir conversa errada.
  WHATSAPP_NUMERO: "", // vazio = botoes de WhatsApp nao aparecem
  WHATSAPP_MENSAGEM: "Olá! Quero saber mais sobre o ORION CLIPS.",

  // ---- Video de demonstracao (pagina inicial) ---------------
  // TROCAR: colar o link do video (YouTube, Vimeo ou arquivo
  // .mp4). Exemplos:
  //   "https://www.youtube.com/watch?v=XXXXXXXXXXX"
  //   "https://youtu.be/XXXXXXXXXXX"
  // Deixe "" (vazio) enquanto nao houver video: a pagina
  // mostra um espaco bonito de "video em breve".
  VIDEO_DEMO_URL: "", // TROCAR pelo link do video de demonstracao

  // ---- Canais das aulas ao vivo (area do cliente) ----------
  // TROCAR: preencher os canais oficiais.
  // CANAL_YOUTUBE aceita: link do canal, "@nomedocanal" ou o
  //   ID do canal (comeca com "UC"). Para a live incorporada
  //   funcionar pelo canal, o ideal e o ID (UC...).
  // CANAL_TWITCH aceita: nome do canal ou link da Twitch.
  CANAL_YOUTUBE: "", // TROCAR pelo canal oficial no YouTube
  CANAL_TWITCH: "",  // TROCAR pelo canal oficial na Twitch

  // Qual plataforma aparece incorporada na pagina de
  // aulas ao vivo na conta do cliente: "youtube" ou "twitch".
  LIVE_PLATAFORMA: "youtube",

  // Opcional: se quiser incorporar uma live/video especifico do
  // YouTube em vez da live do canal, cole o link aqui. Vazio =
  // usa a live ao vivo do CANAL_YOUTUBE.
  LIVE_YOUTUBE_VIDEO_URL: "",

  // ---- Agenda das lives -------------------------------------
  // ensino: aula para iniciantes (comandos basicos, quem recem comprou)
  // demonstracao: live de duvidas com varios clientes
  // TROCAR os horarios/dias pelos reais quando estiverem
  // definidos. Horario sempre no fuso de Brasilia.
  AGENDA_LIVES: {
    ensino: {
      titulo: "Aula para iniciantes",
      descricao: "Para quem recém comprou: comandos básicos, " +
        "primeira configuração e os primeiros cortes, com uma " +
        "pessoa explicando ao vivo.",
      dias: "", // vazio = horario a confirmar no painel
      horario: ""
    },
    demonstracao: {
      titulo: "Live de dúvidas com clientes",
      descricao: "Encontro ao vivo com vários clientes para tirar " +
        "dúvidas, mostrar funções do programa e trocar ideias.",
      dias: "",
      horario: ""
    }
  },

  // ---- Gravacoes das aulas anteriores (legado) --------------
  // Curso gravado novo NAO entra aqui: cadastre no painel, em
  // Administracao > Cursos gravados (titulo + link do YouTube nao
  // listado), e ele aparece so para cliente com plano ativo.
  // Esta lista antiga continua valendo se ja tiver algo. Exemplo:
  //   { titulo: "Como configurar seu primeiro canal",
  //     data: "2026-12-20",
  //     url: "https://www.youtube.com/watch?v=XXXXXXXXXXX" },
  // Enquanto estiver vazio [], a pagina mostra "em breve".
  GRAVACOES: [],

  // ---- Plano (texto exibido no site) ------------------------
  // O preco cobrado de verdade fica no servidor de pagamento;
  // estes valores sao so o texto mostrado nas paginas.
  // ---- Assistencia: horario fixo diario de atualizacao -----
  // Relatos ate o corte entram na atualizacao do mesmo dia;
  // depois, na do dia seguinte. Espelhos: suporte.py (programa)
  // e supabase/functions/_shared/suporte.ts (servidor).
  HORARIO_ATUALIZACAO_DIARIA: "18:00",
  HORARIO_CORTE_RELATOS: "15:00",

  PLANO_PRECO_TEXTO: "R$ 49,50",
  PLANO_NOME: "Plano Fundador"
};
