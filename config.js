// ============================================================
// ORION CLIPS — configuracao do site de venda
// ------------------------------------------------------------
// Este e o UNICO arquivo que o Pedro precisa editar para trocar
// numero de WhatsApp, video de demonstracao, canais das lives,
// agenda e gravacoes. Nao precisa mexer nas paginas.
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
  WHATSAPP_NUMERO: "5500000000000", // TROCAR pelo numero real
  WHATSAPP_MENSAGEM: "Olá! Quero saber mais sobre o ORION CLIPS.",

  // ---- Video de demonstracao (pagina inicial) ---------------
  // TROCAR: colar o link do video (YouTube, Vimeo ou arquivo
  // .mp4). Exemplos:
  //   "https://www.youtube.com/watch?v=XXXXXXXXXXX"
  //   "https://youtu.be/XXXXXXXXXXX"
  // Deixe "" (vazio) enquanto nao houver video: a pagina
  // mostra um espaco bonito de "video em breve".
  VIDEO_DEMO_URL: "", // TROCAR pelo link do video de demonstracao

  // ---- Canais das transmissoes ao vivo ----------------------
  // TROCAR: preencher os canais oficiais.
  // CANAL_YOUTUBE aceita: link do canal, "@nomedocanal" ou o
  //   ID do canal (comeca com "UC"). Para a live incorporada
  //   funcionar pelo canal, o ideal e o ID (UC...).
  // CANAL_TWITCH aceita: nome do canal ou link da Twitch.
  CANAL_YOUTUBE: "", // TROCAR pelo canal oficial no YouTube
  CANAL_TWITCH: "",  // TROCAR pelo canal oficial na Twitch

  // Qual plataforma aparece incorporada na pagina de
  // transmissoes: "youtube" ou "twitch".
  LIVE_PLATAFORMA: "youtube",

  // Opcional: se quiser incorporar uma live/video especifico do
  // YouTube em vez da live do canal, cole o link aqui. Vazio =
  // usa a live ao vivo do CANAL_YOUTUBE.
  LIVE_YOUTUBE_VIDEO_URL: "",

  // ---- Agenda das lives -------------------------------------
  // ensino: live diaria de ensino (tirar duvidas, mostrar uso)
  // demonstracao: live semanal de demonstracao completa
  // TROCAR os horarios/dias pelos reais quando estiverem
  // definidos. Horario sempre no fuso de Brasilia.
  AGENDA_LIVES: {
    ensino: {
      titulo: "Live de ensino e dúvidas",
      descricao: "Todo dia a gente mostra o ORION CLIPS funcionando, " +
        "ensina a configurar e responde as dúvidas de quem está " +
        "testando ou já usa o programa.",
      dias: "Segunda a sexta", // TROCAR se mudar
      horario: "19h (horário de Brasília)" // TROCAR pelo horario real
    },
    demonstracao: {
      titulo: "Demonstração completa da semana",
      descricao: "Uma vez por semana, a demonstração inteira: da live " +
        "sendo monitorada até os cortes prontos, com legenda, capa " +
        "e publicação nas redes.",
      dias: "Quarta-feira", // TROCAR pelo dia real
      horario: "20h (horário de Brasília)" // TROCAR pelo horario real
    }
  },

  // ---- Gravacoes de lives anteriores ------------------------
  // Adicionar uma linha por gravacao, da mais nova para a mais
  // velha. Exemplo:
  //   { titulo: "Como configurar seu primeiro canal",
  //     data: "2026-12-20",
  //     url: "https://www.youtube.com/watch?v=XXXXXXXXXXX" },
  // Enquanto estiver vazio [], a pagina mostra "em breve".
  GRAVACOES: [],

  // ---- Plano (texto exibido no site) ------------------------
  // O preco cobrado de verdade fica no servidor de pagamento;
  // estes valores sao so o texto mostrado nas paginas.
  PLANO_PRECO_TEXTO: "R$ 49,50",
  PLANO_NOME: "Plano Fundador",
  TESTE_DIAS: 3
};
