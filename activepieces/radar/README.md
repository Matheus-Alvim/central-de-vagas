# Lupinha — Radar diário de vagas

O radar usa fontes públicas oficiais Lever e Greenhouse (CI&T, Loadsmart, Wellhub, Valtech e Grupo QuintoAndar), sem IA generativa, sem candidatura automática, sem leitura de e-mails. Filtra geografia, modalidade e cargo por regras conservadoras. Não confirma salário ou aderência integral. Não cobre todo o LinkedIn, Indeed ou Gupy. O registro por URL é idempotente; vagas já gravadas não são removidas automaticamente quando expiram.

## Operação

- Activepieces: gatilho diário às 09:00, horário de Brasília; ação HTTP POST sem corpo, com credencial dedicada guardada como variável criptografada e timeout de 30 s.
- Supabase: Edge Function valida SHA-256 da credencial antes de qualquer acesso ao banco. O código usa configuração privada no servidor; o token original, o identificador do proprietário e a configuração administrativa não pertencem ao repositório.
- O banco permite apenas ao papel service_role executar as duas RPCs. O identificador do proprietário não vem de entrada HTTP. Limite de três execuções autorizadas por dia, 25 registros por execução, URLs de fontes fixas, sem alterar candidaturas ou registros existentes.
- Só contagens são retornadas. Se todas as fontes falharem, retorna erro; falhas parciais são contadas.

## Testes

`node --test activepieces/radar/radar.test.mjs` testa filtros, URLs, HTML, falhas de fontes, autenticação, limite e erros de gravação. A verificação pós-migração confirma RLS e permissões. Em 28/12/2026 o teste de acesso inválido retornou 401; teste real com cinco fontes encontrou e gravou duas oportunidades; repetição encontrou duas e gravou zero. Não houve alterações no frontend. O teste Chromium local não executou porque o binário estava indisponível; o fluxo foi exercitado ao vivo no Activepieces.

## Deploy e manutenção

A migração é separada dos apps frontend. Configure `LUPINHA_OWNER_ID` e `LUPINHA_RADAR_DIGEST` no servidor; nunca publique segredos ou o token original. A chave administrativa nativa fica exclusivamente no runtime Edge. A autenticação própria substitui a exigência de JWT do gateway; mantenha-a e os limites em todos os redeploys. Apague ou revogue uma credencial comprometida no servidor e gere outra exclusivamente no armazenamento seguro do orquestrador. A exposição do endpoint permite tentativas inválidas; o limite do banco só é consumido por credenciais válidas. Monitorar uso dos planos gratuitos. O bot de e-mails e o Telegram são integrações separadas.
