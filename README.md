# Me Encontre Um Trabalho — Central privada
Interface estática no GitHub Pages. Dados no Supabase (RLS por usuário). Não armazena candidaturas nem tokens no localStorage: a sessão dura enquanto a página está aberta. Somente chave publicável no cliente. A preferência de layout (compacto/completo) é a única configuração guardada localmente. Cadastros públicos desativados no serviço de autenticação.
## Desenvolvimento
- `npm ci`
- `npm test`
- `npm run build`
- `npx playwright install chromium --only-shell` e `npm run test:browser`
- Sirva a pasta dist por HTTP para desenvolvimento local. A API de produção não deve ser usada para testes com dados pessoais.
O pipeline publica somente dist após testes. Nunca coloque dados pessoais, credenciais, tokens de e-mail ou chaves administrativas no GitHub. A sincronização é executada por conectores autorizados fora do site, quando disponíveis; a interface não tem acesso direto à caixa postal.

O layout compacto exibe empresa, cargo e situação/local; os detalhes e ações abrem individualmente. O filtro Etapas a verificar reúne Teste, Entrevista e Revisar, sem presumir que todas sejam pendências confirmadas.
