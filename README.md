# Hail

Painel local de projetos e atividade. O servidor escuta somente em 127.0.0.1. As pastas dos projetos e os atalhos são configurados por instalação. Use Node.js 22.18 ou superior; algumas integrações com executáveis e seleção de pasta são específicas do Windows.

- Para preparar: `npm ci` e `npm run build` a partir da raiz.
- Para iniciar: `npm start` e abra http://127.0.0.1:4731.
- Para testar: `npm test` e `npm run check:types`.
- Opcional: copie hail.local.example.json para hail.local.json e informe só configurações locais. Instalações existentes também aceitam o nome anterior de configuração. O arquivo real é ignorado pelo Git. HAIL_DATA_DIR permite usar um diretório de dados separado para uma instalação ou teste.

Histórico, anexos, modelos, perfis e credenciais não fazem parte do repositório. Mantenha o servidor no loopback; não exponha este serviço à rede.
## Sala e Monitoramento

As abas Sala (/sala) e Monitoramento (/monitoramento) alternam entre as duas telas. O endereço inicial ainda abre o Monitoramento.

Abra a Sala para conversar, consultar o histórico local e preparar contexto para o ChatGPT. A campainha é opcional e opera somente após configuração e consentimento; o aviso por e-mail contém só um código. O receptor precisa estar configurado separadamente. Não inclua anexos, perfis, contas ou histórico no Git.

Os retratos oficiais e a arte da Sala são opcionais e ficam em arquivos locais ignorados pelo Git. Sem eles, a Sala usa o tema padrão. A Sala não inicia chamada de voz.

## Estrutura do projeto

- painel/: interface do painel de projetos.
- sala/: interface, conversa e contexto da Sala.
- servidor/: servidor local, integrações e comandos do painel.
- testes/: testes automatizados.

Os pontos de entrada da raiz continuam funcionando para os atalhos e automações locais.

Os estilos fonte são `.scss`; Sala e Monitoramento usam TypeScript no navegador. Servidor, automações e testes também são TypeScript (CommonJS, arquivos `.cts`). O Node.js executa esses módulos diretamente. Os pequenos atalhos `.cjs` da raiz preservam os comandos existentes. Os arquivos gerados ficam em `dist/`. As rotas do navegador e os comandos locais foram preservados.
