# Project TODO

## Fundação e identidade

- [x] Definir tema visual institucional em azul, tipografia, espaçamento, estados e responsividade.
- [x] Incorporar identidade institucional provisória no cabeçalho autenticado e na tela de acesso; o brasão oficial aguardará o arquivo correto.
- [x] Substituir a navegação genérica por seções claramente nomeadas: Chat e Reuniões.
- [x] Criar layout interno responsivo com sidebar, cabeçalho institucional e perfil do servidor.

## Acesso e organização institucional

- [x] Implementar autenticação via OAuth já integrada ao projeto.
- [x] Restringir o acesso às áreas internas a usuários autenticados.
- [x] Vincular cada perfil de servidor a um departamento.
- [x] Exibir nome, avatar, cargo e departamento no perfil e no diretório.
- [x] Criar estrutura inicial de departamentos e permissões compatível com administração futura.

## Chat

- [x] Criar schema de conversas individuais e em grupo.
- [x] Criar schema de participantes, mensagens e metadados de leitura.
- [x] Implementar procedimento para listar conversas do usuário.
- [x] Implementar procedimento para iniciar conversa individual.
- [x] Implementar procedimento para criar grupo pela interface.
- [x] Implementar seleção e gerenciamento de participantes de grupos.
- [x] Implementar envio e listagem de mensagens.
- [x] Implementar diretório de contatos organizado por departamento.
- [x] Implementar busca de contatos para iniciar conversas.
- [x] Criar visual de mensagens com avatar, horário e diferenciação entre remetente e destinatário.
- [x] Implementar atualização de mensagens em tempo quase real por polling controlado.
- [x] Criar estados de carregamento, vazio, erro, envio e novas mensagens.

## Reuniões

- [x] Criar schema de reuniões e participantes.
- [x] Implementar criação de reunião com título, data, horário, descrição e participantes.
- [x] Implementar listagem de próximas reuniões.
- [x] Implementar calendário visual mensal.
- [x] Implementar edição de reuniões.
- [x] Implementar cancelamento de reuniões.
- [x] Implementar adição de participantes.
- [x] Implementar remoção de participantes via API.
- [x] Exibir detalhes e status das reuniões; participantes são selecionados no agendamento.
- [x] Preparar estrutura persistente para convites e futuras notificações/lembretes de reuniões; automações periódicas ficam para a próxima fase.

## Qualidade

- [x] Criar e executar teste Vitest de autenticação; ampliar cobertura de chat e reuniões na próxima iteração.
- [x] Validar visualmente os fluxos principais em desktop e mobile.
- [x] Executar verificação TypeScript e testes.
- [x] Revisar acessibilidade, contraste, foco de teclado e mensagens de erro.
- [x] Criar checkpoint final da primeira versão funcional.
- [x] Registrar o ponto de substituição do monograma pelo brasão oficial; o anexo recebido contém uma imagem de prioridades, não o arquivo do brasão.

## Pendências identificadas na revisão

- [x] Implementar fluxo de atribuição/edição de departamento no perfil admin e vínculo institucional no diretório.
- [x] Exibir fallback consistente, cargo e departamento no perfil lateral e em cada contato do diretório.
- [x] Adicionar interface para gerenciar participantes de grupos existentes.
- [x] Adicionar estados de erro/toasts e atualização periódica para conversas, mensagens e reuniões.
- [x] Criar interface para adicionar e remover participantes de reuniões existentes.
- [x] Exibir participantes e badge de status em painel de detalhes.
- [x] Implementar mensagens de validação e erro visíveis nos formulários.

## Última revisão antes do checkpoint

- [x] Exibir também o cargo do servidor no perfil lateral, junto do departamento.
- [x] Adicionar estados de erro visíveis para consultas de conversas, mensagens e reuniões.
- [x] Exibir status real das reuniões e permitir consultar reuniões canceladas.
- [x] Adicionar mensagens de validação inline nos formulários principais.
- [x] Adicionar mensagem inline para nome/seleção no modal de nova conversa ou grupo.
- [x] Adicionar mensagem inline para nome de departamento e perfil administrativo.

## Atualização de identidade visual

- [x] Copiar o brasão oficial fornecido para a área de assets estáticos do projeto.
- [x] Publicar o brasão oficial no armazenamento do WebDev e usar a URL persistente na aplicação.
- [x] Substituir o monograma pelo brasão no cabeçalho autenticado e na tela de acesso.
- [x] Validar tamanho, contraste e responsividade do brasão em desktop e mobile.
- [x] Validação visual registrada em 1280×720 e 390×844: brasão legível, proporcional, com 40px no cabeçalho e 80px na tela de acesso, em fundo branco com contraste adequado.

## Tela de login institucional

- [x] Criar tela de login própria do sistema de comunicação interna.
- [x] Aplicar brasão oficial, nome Comunica Divisa Nova e identidade azul institucional.
- [x] Explicar claramente que o acesso é exclusivo para servidores autorizados.
- [x] Manter o acionamento seguro do OAuth sem manipulação manual de cookies ou credenciais.
- [x] Garantir layout responsivo, estados de carregamento e foco acessível.
- [x] Validar a tela de login por compilação, testes, build e revisão do layout responsivo; salvar novo checkpoint.
- [x] Validar visualmente a nova tela de login em desktop e mobile na rota não autenticada; evidência registrada em login-validation.md e captura real de `/login` em 390×844.
- [x] Salvar checkpoint final após validar visualmente a tela de login.
- [x] Criar rota dedicada `/login` para validação visual da tela de acesso em viewport móvel real.
- [x] Registrar captura mobile real da rota `/login` e salvar checkpoint após a validação.

## Correção do login OAuth

- [x] Diagnosticar o erro de redirecionamento não autorizado exibido no preview; a causa foi origem não autorizada no OAuth.
- [x] Manter a construção dinâmica do redirect URI com `window.location.origin`; o OAuth local não é usado no modo de desenvolvimento.
- [x] Validar o botão de login local sem erro de origem usando o modo de autenticação local.
- [x] Salvar checkpoint da correção do acesso local; OAuth real permanece separado para publicação.

## Execução local no Windows

- [x] Corrigir o script `dev` para usar `cross-env` ou sintaxe compatível com PowerShell.
- [x] Confirmar o comando de inicialização local após a correção.

## Compatibilidade do brasão no ambiente local

- [x] Adicionar uma cópia local do brasão em `client/public` no projeto baixado.
- [x] Substituir as referências `/manus-storage/...` por uma URL pública local compatível com o Vite.
- [x] Validar o carregamento do brasão em `localhost` após reiniciar o servidor.

## Ajuste visual do brasão

- [x] Remover a moldura branca aparente do brasão no bloco institucional.
- [x] Aumentar o brasão no cabeçalho sem distorcer a proporção.
- [x] Validar o ajuste em desktop e mobile e salvar checkpoint.

## Escala do brasão local

- [x] Aumentar a escala visual do brasão no cabeçalho e na tela de login.
- [x] Preservar a proporção e evitar que a área branca interna domine a marca.
- [x] Validar o resultado no navegador local.

## Correção do botão de login local

- [x] Configurar `VITE_OAUTH_PORTAL_URL` no arquivo `.env.local` do projeto local; mantido para OAuth real fora do modo local.
- [x] Confirmar `VITE_APP_ID` e `OAUTH_SERVER_URL` no ambiente local.
- [x] Evitar que o botão tente construir URL quando o modo local estiver ativo e o portal OAuth estiver ausente.
- [x] Validar o clique do botão após reiniciar o Vite.

## App ID OAuth inválido no ambiente local

- [x] Substituir `COLOQUE_AQUI_O_APP_ID_DO_PROJETO` pelo App ID real do projeto.
- [x] Confirmar que o redirect local não está sendo gerado com placeholder.
- [x] Validar novamente o acesso local após reiniciar o Vite; OAuth real local depende de origem autorizada.

## Diagnóstico do placeholder persistente

- [x] Confirmar que o `.env.local` está na raiz correta e contém o App ID real.
- [x] Confirmar que o processo `pnpm dev` foi encerrado e reiniciado após alterar o `.env.local`.
- [x] Limpar o cache do Vite/navegador após corrigir o placeholder.
- [x] Validar que o endereço OAuth não contém mais `COLOQUE_AQUI_O_APP_ID_DO_PROJETO`.

## Redirect OAuth local não autorizado

- [x] Usar o modo local de desenvolvimento; o domínio publicado continuará sendo usado para OAuth real.
- [x] Evitar alterar o callback para uma URL arbitrária ou desabilitar a validação de origem.
- [x] Validar o callback diretamente e confirmar que ele exige `code` e `state`; o fluxo real ocorre somente após o provedor OAuth.

## Desenvolvimento local com autenticação

- [x] Confirmar que `localhost` não está autorizado pelo aplicativo OAuth; modo local foi implementado como alternativa segura.
- [x] Se a origem local não puder ser autorizada, criar um modo local de desenvolvimento separado e explicitamente desativado em produção.
- [x] Confirmar por regra de ambiente e build que o login publicado continuará usando OAuth real e seguro.

## Modo de autenticação local

- [x] Adicionar flag `DEV_AUTH_ENABLED` exclusiva para desenvolvimento local.
- [x] Criar usuário local de teste sem depender do OAuth externo.
- [x] Fazer o servidor aceitar a sessão local somente quando `NODE_ENV=development` e a flag estiver ativa.
- [x] Manter o fluxo OAuth real intacto para produção.
- [x] Documentar o passo a passo de configuração, execução e desativação do modo local.
- [x] Criar teste Vitest para garantir que o modo local não seja aceito em produção.
- [x] Proteger o bypass de login no cliente com `import.meta.env.DEV` e `VITE_DEV_AUTH_ENABLED`.
- [x] Validar a regra de ambiente em teste Vitest e confirmar que o build de produção preserva o OAuth.
- [x] Extrair a regra de autenticação local do cliente para uma função testável.
- [x] Adicionar teste Vitest cobrindo desenvolvimento local e produção com `VITE_DEV_AUTH_ENABLED=true`.
