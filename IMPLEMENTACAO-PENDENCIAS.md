# Implementação das pendências — controle-teste

Base utilizada: `controle-teste-atualizado(2).zip` enviado em 27/11/2026. O ZIP original foi preservado.

## Alterações aplicadas no código

- Solicitação de visita pelo cliente, limitada aos estabelecimentos já autorizados; pedido criado como `agendada` e identificado pelo UID autenticado.
- ADM recebe notificação exclusiva para novas solicitações de visita. O ícone/botão Visitas sinaliza solicitações novas ainda não visualizadas. Ao abrir Notificações, os pedidos são marcados como visualizados; ao confirmar/rejeitar, a notificação pendente sai da fila do ADM.
- ADM pode ajustar data/horário e alterar o estado para aguardando confirmação, confirmada, realizada ou cancelada. Atualizações voltam ao cliente por notificação direcionada ao estabelecimento.
- Cliente recebe uma central própria de notificações, com histórico e sinalização de não lidas.
- Serviços, obras/OS e visitas são atualizados em tempo real no portal do cliente por consultas filtradas por estabelecimento autorizado.
- Sinalizações de novidade no portal do cliente para Serviços, Obras/OS (incluindo atualizações do orçamento previsto) e Visitas; cada seção atualiza o marco de visualização ao ser aberta. Notificações são marcadas como lidas ao abrir a central.
- Perfil do cliente pode ser ativado sem loja vinculada. O cliente consegue entrar, mas não recebe dados empresariais até que um estabelecimento seja vinculado e aprovado. O administrador pode adicionar o vínculo posteriormente.
- Exclusão de estabelecimento remove somente o documento da loja e os vínculos correspondentes; mantém o perfil global e preserva serviços, obras, visitas e comprovantes históricos sem transferi-los.
- Botão “Serviços já pagos” ao lado de “Novo serviço”.
- Área “Conheça nossa empresa” na visualização do cliente.
- Área de APK em Nossa Empresa: ADM pode abrir o gerador ou enviar APK existente; cliente pode baixar a versão disponibilizada.
- Removido o item de navegação “Configuração” após Nossa Empresa e retirados alertas genéricos de sucesso do backup do painel administrativo.
- Contato flutuante WhatsApp continua sendo link direto para o número empresarial existente, sem API.
- Agendador de backup já tinha 04:00 configurado; essa configuração foi preservada.
- Porta padrão do servidor local alterada para 4173.
- Por último, implementado o comprovante consolidado automático na quitação: cada pagamento é registrado como parcela; ao quitar via pagamento rápido, alteração de status ou emissão manual, é gerado o consolidado com histórico completo. O comprovante fica vinculado ao serviço, sincroniza pelo Firestore e aparece na Central de Comprovantes para ADM e cliente.

## Regras Firebase que precisam ser publicadas pelo administrador

Foram atualizados localmente `firestore.rules` e `storage.rules` para:

1. permitir que cliente aprovado crie apenas a própria solicitação de visita em estabelecimento ao qual já tem vínculo ativo;
2. permitir que cliente altere somente o campo `read` das próprias notificações;
3. permitir leitura da referência `settings/app_release` por cliente aprovado com estabelecimento;
4. permitir upload administrativo e download autenticado de APKs em `app-releases/`.

**As regras não foram publicadas no Firebase.** Até a publicação das duas regras, a solicitação de visita e o envio/consulta do APK podem falhar no Firebase remoto. Nenhuma alteração foi feita no projeto Firebase de produção.

## Validação

- A transpilação sintática TypeScript/TSX de todos os arquivos em `src` passou.
- `npm ci --ignore-scripts --no-audit --no-fund` excedeu o tempo limite neste ambiente, sem instalar as dependências.
- Por isso, não foi possível executar `npm run build`, `npm run lint` nem teste funcional integrado com Firebase.
- Nenhum commit, push ou publicação foi realizado.

## Teste local no Windows

Na pasta do projeto:

```powershell
npm ci
npm run dev
```

O servidor usa a porta padrão `4173`. Acesse `http://localhost:4173`.
