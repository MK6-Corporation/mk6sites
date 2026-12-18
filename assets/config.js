// Configuração dos formulários MK6 Sites.
window.MK6_CONFIG = {
  // WhatsApp da MK6 que recebe as solicitações (só números, com 55 + DDD).
  // Vazio: o cliente vê o resumo com o botão "Copiar resumo".
  WHATSAPP: "5562981861609",

  // URL do Google Apps Script (termina em /exec) que cria a pasta de cada pedido
  // no Google Drive e guarda os arquivos enviados. Vazio: os campos de envio de
  // arquivo ficam escondidos e o cliente só pode colar links.
  WEBHOOK_URL: "https://script.google.com/macros/s/AKfycbzyQ5smIWqXP-oH9tpV3OGPPeNgZ9DtgfI1sfg6-5cMVeCFYwOPzRzDfPPy3KI_WEwLrg/exec",

  // Tamanho máximo de cada arquivo enviado pelo formulário (MB). Igual ao MAX_MB do Apps Script.
  MAX_MB: 25,
};
