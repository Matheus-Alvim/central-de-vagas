# Activepieces - integração privada em preparação

**Estado:** laboratório de código + proposta de entrada privada. Sem credenciais, sem execução agendada nem envio de e-mails; não altera a Central atual. Não é um export importável do editor. A montagem dos nós deve ser validada no workspace Activepieces Cloud autenticado.

## Fluxo visual proposto
1. Gatilho agendado: cada duas horas por caixa (12 * 2 * 31 = 744 execuções/mês, antes de retentativas; reservar margem). Usar no máximo uma rotina diária adicional de busca de vagas (31). Confirmar preços e créditos no painel antes de ativar. Não usar etapas de IA pagas.
2. Gmail e Outlook: conexões separadas, exclusivamente contas de candidatura autorizadas. Filtrar candidatos a devolutivas na origem, solicitar somente campos de assunto/data/ID e identidade explícita, limitar e paginar. Não usar a conta de login do Activepieces como caixa de candidaturas. Não autorizar operações de envio, exclusão ou alteração. Se o conector exigir mais permissão de forma inseparável, parar antes de ligar a caixa real.
3. Code: usar o classificador de `classify.mjs` com a interface `classifyBatch({source,messages})`. Somente regras determinísticas e dados mínimos. O adaptador do conector, com formato real dos campos, ainda precisa ser validado.
4. Revisão: os retornos com identidade incompleta não são inferidos; ambiguidades vão para Revisar. Mesma mensagem da mesma origem recebe chave SHA-256 estável. Não fundir vagas apenas por empresa e cargo.
5. HTTP POST: enviar SOMENTE `{"events":[...]}` para o futuro endpoint de intake; segredo específico do webhook, guardado no armazenamento de conexão, sem chave administrativa do banco. Não colocar segredo na URL, arquivos, export ou logs. Não ativar se a ferramenta não permitir armazenamento seguro e retenção aceitável.
6. Supabase: a proposta SQL cria uma fila isolada, sem acesso de anon/authenticated e sem alteração das tabelas atuais. A Edge Function usa owner fixo de configuração e a chave administrativa somente internamente. O handler valida método, mídia, segredo, tamanho, esquema e datas, e retorna contagens sem dados. O SQL e o runtime Deno ainda precisam de testes de integração antes de deploy, bem como a validação do proprietário real.
7. Revisão ainda a implementar: conciliar fila com a vaga correta, respeitar a data do evento, conflitos, edição manual, deduplicação entre provedores; depois habilitar atualização efetiva do hub e alertas Telegram. A integração de sugestões de vagas é uma fase separada, com fontes permitidas.
8. Antes de substituir os agendamentos existentes, executar laboratório, validar autorização/privacidade e rodar em paralelo sem gravação pelo menos um ciclo completo, comparando resultados.

## Testes
`npm test` inclui nove testes desta integração, usando somente dados fictícios e um adaptador de banco simulado. Não comprova funcionamento no Activepieces Cloud, no banco real ou na caixa postal.
