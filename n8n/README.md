# Central de Vagas — laboratório n8n 01

**Ambiente isolado, exclusivamente fictício.** Este fluxo não substitui as automações em produção. Não inclui credenciais nem nós que acessam Gmail, Outlook, Supabase ou Telegram. As duas entradas são amostras sintéticas estruturadas; não são conectores de e-mail reais.

## Abrir no n8n
1. Em uma instância local/Community Edition, crie um workflow e importe `central-vagas-laboratorio.json` pela opção de importar JSON.
2. Não publique o workflow. Clique em Execute workflow (trigger manual).
3. Abra “Prévia privada (sem gravação)” e confira a saída.

## Resultado esperado
- 8 mensagens de duas caixas simuladas;
- 4 candidaturas fictícias consolidadas;
- 1 envio, 1 teste, 1 encerramento, 1 revisão;
- 1 alerta genérico ignorado, 3 ocorrências reunidas por chave;
- 0 gravações, 0 envios de e-mail, 0 credenciais.

## Testes
`npm test` na raiz do repositório inclui testes da lógica exportada, deduplicação, conflitos, eventos antigos, triagem, separação por identificador de vaga e ausência de conexões externas. `node n8n/build-lab.js` regenera o JSON; o teste de reprodutibilidade exige que o arquivo versionado esteja atualizado.

## Próximos incrementos (não implementados)
1. Ambiente n8n de execução persistente, com autenticação, criptografia de credenciais e orçamento zero. O GitHub Pages continua apenas o frontend.
2. Credenciais OAuth próprias do Gmail/Outlook, concedidas pelo titular; escopo mínimo de leitura, sem compartilhar senhas, chaves ou tokens no Git.
3. Extração real de empresa/cargo e data, paginação, deduplicação contra o histórico, validação manual de ambiguidades, testes com caixas e base de testes.
4. Escrita restrita e autenticada no Supabase usando apenas registros do titular, sem substituir nem diminuir RLS; teste de integração antes de migrar a sincronização existente.
5. Monitoramento, agendamento e integração de Telegram em fase posterior.

A classificação atual usa regras determinísticas e amostras com metadados fornecidos. Não é um classificador de todos os e-mails reais, não extrai descrições e não deve ser usado em produção.

## Validação do laboratório
Execução real na CLI do n8n Community Edition 2.50.19, em uma instância temporária isolada: importação bem-sucedida, 7 nós executáveis concluídos com sucesso, execução final registrada como success no banco local do n8n. Saída conferida: 8 entradas, 4 candidaturas, 2 etapas a verificar, 1 ignorada, 3 ocorrências reunidas, 0 gravações e 0 envios. O runner Python apresentou aviso de ambiente ausente; o fluxo usa exclusivamente JavaScript e foi concluído. O ambiente não é uma hospedagem 24/7.
