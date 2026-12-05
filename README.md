# Hail

Painel local de projetos e atividade. O servidor escuta somente em 127.0.0.1. As pastas dos projetos e os atalhos são configurados por instalação. Use Node.js 22+; algumas integrações com executáveis e seleção de pasta são específicas do Windows.

- Para iniciar: node server.cjs e abra http://127.0.0.1:4731.
- Para testar: node --test.
- Opcional: copie hail.local.example.json para hail.local.json e informe só configurações locais. Instalações existentes também aceitam o nome anterior de configuração. O arquivo real é ignorado pelo Git. HAIL_DATA_DIR permite usar um diretório de dados separado para uma instalação ou teste.

Histórico, anexos, modelos, perfis e credenciais não fazem parte do repositório. Mantenha o servidor no loopback; não exponha este serviço à rede.
## Sala das Três

Abra /sala para conversar, consultar o histórico local e preparar contexto para o ChatGPT. A campainha é opcional e opera somente após configuração e consentimento; o aviso por e-mail contém só um código. O receptor precisa estar configurado separadamente. Não inclua anexos, perfis, contas ou histórico no Git.

A configuração dos avatares permite apontar para uma rodada que contenha a imagem original dos participantes. Sem essa configuração a interface usa o fundo padrão. A Sala não inicia chamada de voz.

## Estrutura do projeto

- painel/: interface do painel de projetos.
- sala/: interface, conversa e contexto da Sala das Três.
- servidor/: servidor local, integrações e comandos do painel.
- testes/: testes automatizados.

Os pontos de entrada da raiz continuam funcionando para os atalhos e automações locais.
