# Rail

Painel local de projetos e atividade. O servidor escuta somente em 127.0.0.1. As pastas dos projetos e os atalhos são configurados por instalação. Use Node.js 22+; algumas integrações com executáveis e seleção de pasta são específicas do Windows.

- Para iniciar: node server.cjs e abra http://127.0.0.1:4731.
- Para testar: node --test.
- Opcional: copie rail.local.example.json para rail.local.json e informe só configurações locais. O arquivo real é ignorado pelo Git. RAIL_DATA_DIR permite usar um diretório de dados separado para uma instalação ou teste.

Histórico, anexos, modelos, perfis e credenciais não fazem parte do repositório. Mantenha o servidor no loopback; não exponha este serviço à rede.