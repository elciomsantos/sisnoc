# Plano de criação da plataforma NOC

## 1. Objetivo e premissas

Criar uma plataforma centralizada para monitorar o **Digifort 7.4.1**: os servidores Digifort que integram as **800 câmeras** e um **servidor Digifort específico para as centrais de alarmes**, além das redes e dos sistemas **SIGMON, SICAV e SIGAV**. A plataforma consolidará eventos e incidentes e oferecerá painéis para operadores e TV. O Zabbix será a fonte principal de monitoramento; Prometheus será incluído somente para métricas de aplicações que justifiquem esse uso. Métricas de alta frequência permanecem nas ferramentas de monitoramento; o PostgreSQL do NOC guarda estados consolidados, eventos e dados operacionais.

O plano segue `specs/especificacao.md` e as 12 especificações executáveis em `modelos/modelos.md`. A implantação é incremental, com validação e rollback por fase. Nenhuma ação corretiva automática em RAID/discos e nenhuma alteração em serviços existentes sem inventário e plano de reversão.

## 2. Arquitetura alvo

- **Coleta:** Zabbix Server/Agent 2, SNMP e ICMP para os servidores Digifort de câmeras, o servidor Digifort dedicado a alarmes e a rede; Blackbox para HTTP(S), TCP, DNS e ICMP; Prometheus somente para endpoints `/metrics` selecionados. A cobertura das câmeras e centrais será definida com base nas informações que o Digifort 7.4.1 disponibiliza por interface/API/evento, sem assumir coleta direta de cada câmera ou central pelo NOC.
- **Aplicação:** frontend Next.js/TypeScript, backend NestJS/TypeScript, PostgreSQL próprio e Redis/BullMQ para cache e filas quando usados.
- **Visualização:** interface operacional NOC, rota de TV somente leitura e Grafana provisionado para painéis técnicos/históricos.
- **Integração:** SIGAV por API/webhook autenticado, com TLS, validação, idempotência, retentativa e fila de falhas; sem acesso direto ao banco SIGAV.
- **Implantação:** Docker Compose em Ubuntu Server, volumes persistentes, redes segregadas e nginx como ponto público único. Banco NOC e banco Zabbix com credenciais e armazenamento separados.
- **Segurança/operação:** RBAC, auditoria, secrets fora do Git e dos logs, backups externos criptografados, restauração periódica e monitoramento externo da própria plataforma.

## 3. Fases de execução

| Fase | Trabalho e entregáveis | Critério para avançar |
|---|---|---|
| **0. Descoberta e inventário** | Levantar hosts (CPU, RAM, SO, discos/SMART/RAID, Docker), serviços, containers, portas e topologia. Inventariar os servidores Digifort 7.4.1 que atendem às 800 câmeras e identificar separadamente o servidor Digifort específico ao qual as centrais de alarmes estão ligadas. Registrar capacidade, interfaces e dependências de cada servidor. Mapear rede, SIGMON/SICAV/SIGAV, responsáveis, volume de métricas/eventos e retenção. Confirmar acesso autorizado à documentação e a ambiente de teste do Digifort. | Inventário revisado; relação entre câmeras/centrais e respectivos servidores Digifort conhecida; capacidade e conflitos de portas/recursos conhecidos; nenhum serviço existente alterado. |
| **1. Desenho e decisões** | Definir ambientes, DNS/TLS, redes, volumes, política de backup, retenção, severidade/escalonamento, ativos prioritários, limites e critérios operacionais. Validar contrato/API, autenticação e eventos do SIGAV. Definir ORM/migrações e arquitetura de sessão. | Decisões registradas, contratos de integração disponíveis ou pendências atribuídas, arquitetura aprovada pela operação. |
| **2. Base de monitoramento** | Preparar Compose e redes; implantar Zabbix e banco dedicado; cadastrar hosts-piloto e validar agente/SNMP/ICMP. Começar pelo monitoramento da própria infraestrutura essencial. | Coleta piloto confiável, sem portas de banco expostas ao host; persistência e acesso administrativo restritos. |
| **3. Cobertura de infraestrutura** | Aplicar templates Linux/Windows aos servidores de monitoramento das câmeras e das centrais de alarmes, além de switches, discos/RAID, links e bancos. Validar saúde dos serviços/processos e limiares; testar disponibilidade, recuperação, múltiplos destinos de link e itens somente leitura. | Métricas e alarmes relevantes validados em ativos de teste, com falsos positivos ajustados e sem comandos destrutivos. |
| **4. Digifort de câmeras e Digifort de alarmes** | Homologar separadamente os servidores Digifort 7.4.1 de câmeras e o servidor Digifort dedicado às centrais de alarmes. Verificar saúde de cada servidor/serviço; para câmeras, estado e, se exposto e necessário, gravação/canais; para alarmes, conectividade e fluxo/estado dos eventos das centrais. Identificar APIs, SDKs, eventos ou relatórios suportados e permissões/licenças necessárias; usar checks diretos de rede apenas como complemento aprovado. | Cobertura, limites e dependências de cada servidor documentados; amostra representativa das 800 câmeras e fluxo de alarme validados; falha de um servidor distinguível de falha de ativo conectado, sem carga excessiva e sem depender de interface não homologada. |
| **5. Aplicação NOC — dados e API** | Criar migrações PostgreSQL, usuários/papéis, inventário referenciado, fontes, estados, eventos, incidentes, histórico, manutenção, integração, notificações e auditoria. Implementar API versionada, autenticação/autorização, ingestão idempotente, deduplicação, transições de incidentes, health checks e logs estruturados. | Contratos OpenAPI, migrações aplicáveis, ingestão duplicada segura, regras de domínio e autorização validadas. |
| **6. Aplicação NOC — interface** | Implementar login e RBAC; visão geral, equipamentos, detalhes/histórico, fila e detalhe de incidentes, manutenção/admin e painel `/tv`. Adicionar atualização de estado e tratamento visível de dados desatualizados. | Fluxos operacionais principais funcionam por papel; painel TV legível em 1080p e sem acesso administrativo. |
| **7. Integração SIGMON, SICAV, SIGAV e notificações** | Para cada sistema, levantar interfaces e definir se a integração será por API, webhook, métrica exposta ou apenas monitoramento de disponibilidade. Implementar os contratos autorizados; aplicar autenticação, request ID, validação, logs sem segredos, retries/backoff e dead-letter onde houver troca de eventos. Configurar canais e escalonamento aprovados. | Cada sistema tem matriz de integração e proprietário técnico; endpoints/eventos acordados são observados ou recebidos uma vez; falhas transitórias são retentadas e falhas persistentes rastreáveis. |
| **8. Dashboards e observabilidade** | Provisionar Grafana e painéis de visão geral, servidores, rede, segurança, links, bancos, RAID e incidentes. Monitorar serviços NOC e configurar fonte independente externa. | Dados coerentes com fontes, indicação de desatualização, alerta da própria plataforma dentro do objetivo de até 2 minutos. |
| **9. Segurança, backup e homologação** | Revisar os 20 controles definidos em `specs/seguranca.md`; verificar exposição, RBAC, sessão, entradas, dependências, TLS, headers, rate limit, logs e secrets. Implementar backups de bancos/configurações, cópia externa criptografada e ensaio de restauração. Rodar matriz de 12 testes da SPEC-12. | Evidências registradas; restauração isolada funcional; riscos e itens não verificados documentados; critérios de aceite cumpridos ou exceções aceitas pela operação. |
| **10. Entrada em produção e operação** | Publicar em janela controlada, acompanhar alertas, filas, espaço e desempenho. Entregar runbooks de início/parada, atualização, backup/restauração, rotação de segredo, diagnóstico e rollback por fase; treinar operadores. | Aceite formal da operação, responsáveis e escalonamento definidos, runbook utilizável e plano de rollback disponível. |

## 4. Sequência técnica resumida

```text
Inventário → decisões de arquitetura → Zabbix/base de coleta
          → cobertura de infraestrutura e segurança eletrônica
          → banco/API NOC → interface operacional/TV
          → integração SIGAV/notificações → dashboards
          → segurança, restauração e homologação → produção
```

O desenvolvimento do modelo de dados e dos contratos de API pode começar após a fase 1, em paralelo à expansão dos templates, desde que os identificadores de ativos e eventos e os contratos de integração estejam acordados. A ativação integrada em produção depende da coleta piloto e do inventário.

## 5. Requisitos transversais

- **Eventos:** chave externa única por fonte, deduplicação de incidentes, agrupamento/tolerância a flapping, dependências de ativos e supressão durante manutenção. Guardar timestamps em UTC.
- **Acesso:** papéis `admin`, `operator`, `viewer` e `tv`; autorização aplicada no backend. Operações de incidente registram histórico e auditoria.
- **Dados e retenção:** definir antes da produção a retenção de eventos, logs e métricas; provisionar índices e housekeeping. Não transformar o PostgreSQL NOC em armazenamento de séries temporais de alta frequência.
- **Resiliência:** timeouts, circuit breaker para SIGAV, retries limitados e fila de falhas; alertas para falha de backup e indisponibilidade dos serviços NOC.
- **Segurança de coleta:** SNMPv3 quando disponível; SNMPv2c restrito a VLAN/ACL; scripts SMART/RAID somente leitura.
- **Entrega:** migrações versionadas, OpenAPI atualizado, documentação operacional, testes de domínio/integração e rollback documentado por fase.

## 6. Pendências que bloqueiam dimensionamento ou desenho final

1. Inventário real dos hosts, discos/SSD, capacidade disponível, serviços e portas em uso, distinguindo servidores Digifort de câmeras do servidor Digifort dedicado às centrais de alarmes.
2. Versão/build e topologia do Digifort 7.4.1, distribuição das 800 câmeras por servidor/site, indicadores por câmera, interface suportada (API/SDK/eventos) e limites de consulta; frequência de coleta e retenções.
3. Topologia, VLANs, rotas e ACLs para agentes, SNMP e sistemas monitorados.
4. Interfaces, APIs, credenciais de teste e responsáveis técnicos de SIGMON, SICAV e SIGAV; confirmar quais enviam eventos e quais precisam apenas de checks de disponibilidade.
5. Contratos SIGAV e demais integrações: eventos/cadastros, autenticação, assinatura de webhook, limites e política de reenvio.
6. Regras de severidade, escalonamento, janelas de manutenção e destinatários dos alertas.
7. Domínio/certificados, destino de backup fora do host e objetivos de RPO/RTO.
8. Escolhas em aberto nos documentos: ORM (Prisma ou TypeORM), necessidade efetiva de Redis/Prometheus e canal final de notificação.

## 7. Pontos a harmonizar antes da implementação

- **Persistência:** o modelo contém `GF_DATABASE_HOST=grafana-db` como possibilidade, mas a lista de serviços prevê Grafana com banco interno/volume. Decidir entre SQLite persistente ou adicionar um banco Grafana dedicado; não reutilizar credenciais do NOC/Zabbix.
- **Autenticação da TV:** o modelo menciona tanto acesso público com token dedicado quanto papel `tv`. Definir emissão, armazenamento, rotação e exposição desse token sem torná-lo público no bundle.
- **SIGAV:** os critérios usam respostas `202` e dead-letter após cinco falhas, enquanto o modelo de filas prevê até cinco tentativas e a seção de integração indica retentativas configuráveis. Fixar um contrato único (status HTTP, quantidade de tentativas, janela e confirmação de entrega).
- **Health readiness:** o endpoint verifica Zabbix API/Redis, embora Redis seja opcional. Distinguir dependências obrigatórias de opcionais para readiness não falhar por componente não adotado.
- **Segurança do webhook:** explicitar proteção contra replay (timestamp/nonce e janela), rotação de segredo e comportamento em indisponibilidade.
- **Escopo de aceite:** vários critérios numéricos (cobertura, Lighthouse, latências) devem ser tratados como metas de homologação e ajustados após protótipo/carga representativa.

## 8. Pesquisa de integração Digifort 7.4.1

A documentação pública da Digifort confirma que existe um pacote **SDK/API** para integração. O catálogo da Digifort descreve interfaces HTTP/RTSP/ActiveX e bibliotecas C#, e também cita comandos para eventos e alarmes, controle de vídeo e outras funções. O catálogo descreve APIs HTTP REST para integração de terceiros. Isso indica um caminho plausível para o NOC consultar/receber informações, mas não confirma quais comandos estarão disponíveis na instalação/licença específica.

A documentação de recursos do Digifort também descreve recebimento de notificações de eventos via HTTP/Global Events. Essa capacidade pode servir ao fluxo de eventos, desde que seja confirmada para a edição/licença instalada e configurada no servidor correto. A API/SDK deverá ser avaliada separadamente nos servidores Digifort de câmeras e no servidor Digifort dedicado às centrais de alarmes.

**Conclusão preliminar:** há API/SDK para integração; falta obter o manual técnico específico do SDK/API compatível com o build instalado, confirmar autenticação, comandos de leitura de estado, modelo de eventos, limites, requisitos de licença e portas/configuração habilitadas. Até essa validação, o plano não presume nomes de endpoints nem semântica de status. Como fallback complementar, Zabbix/Blackbox podem monitorar saúde do host, serviços e portas, mas isso não substitui estado por câmera ou eventos de alarme.

Fontes consultadas:

- [Catálogo oficial Digifort — SDK/API e interfaces de integração](https://www.digifort.com.br/Downloads/Documents/Catalogo_Digifort.pdf)
- [Matriz oficial de recursos — API/ActiveX/OCX/HTTP e eventos via HTTP](https://digifort.global/resources/feature-matrix/)
- [Notas oficiais da versão 7.4.1.0](https://digifort.global/news/releases/version-741/)
- [Downloads oficiais Digifort 7.4.1 — manuais e notas de versão](https://digifort.global/resources/software-download/)
- [Contato oficial Digifort para solicitar documentação/acesso de integração](https://www.digifort.com.br/contato.php)

## 9. Critério de conclusão do projeto

Considerar o sistema pronto quando os 12 cenários de aceite estiverem evidenciados em homologação, a cobertura dos servidores Digifort 7.4.1 de câmeras e do servidor Digifort dedicado às centrais de alarmes estiver validada, SIGMON/SICAV/SIGAV estiverem cobertos conforme interfaces acordadas, integração e ingestão forem idempotentes, os perfis estiverem validados, backups tiverem restauração comprovada, o NOC monitorar a si próprio por fonte independente, não houver exposição indevida de portas/secrets e a equipe operacional aceitar documentação e fluxos.

## 10. Referências internas

- [Especificação técnica](specs/especificacao.md)
- [Modelos e especificações executáveis](modelos/modelos.md)
- [Diretrizes de auditoria de segurança](specs/seguranca.md)
- [Validador de segurança](specs/validator.md)
- [Optimizer](specs/optimizer.md)
- [Build orchestrator](specs/build-orchestrator.md)
