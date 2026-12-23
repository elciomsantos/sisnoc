# Especificação Técnica --- Plataforma NOC

**Documento:** Especificação funcional e técnica\
**Projeto:** Plataforma NOC integrada ao SIGAV\
**Versão:** 1.0\
**Status:** Especificação inicial --- sujeita à validação do ambiente

------------------------------------------------------------------------

## 1. Objetivo

Implantar uma plataforma centralizada de Network Operations Center (NOC)
para acompanhar, em tempo próximo do real, a disponibilidade, o
desempenho e os eventos de infraestrutura e segurança.

A solução deverá consolidar informações de servidores, câmeras, DVRs,
alarmes, rede, aplicações, armazenamento, links de internet e bancos de
dados. Também deverá disponibilizar um painel web e uma visualização
otimizada para TV/monitor na central de operação.

A plataforma deverá integrar-se ao SIGAV sem duplicar desnecessariamente
os cadastros e as regras operacionais existentes.

## 2. Escopo funcional

A plataforma deverá contemplar:

1.  **Servidores:** disponibilidade, CPU, memória, processos, serviços e
    utilização de recursos.
2.  **Câmeras e DVRs/NVRs:** disponibilidade de rede e serviços, acesso
    HTTP/HTTPS, RTSP e, quando suportado pelo fabricante, estado dos
    canais e gravações.
3.  **Alarmes:** recebimento, consolidação, classificação, histórico e
    acompanhamento de eventos.
4.  **Rede e switches:** disponibilidade, interfaces, tráfego, erros,
    descarte de pacotes e estado de portas, preferencialmente via SNMP.
5.  **Serviços e aplicações:** verificação de processos, portas,
    endpoints HTTP/HTTPS, DNS e conectividade TCP.
6.  **Discos e RAID:** capacidade, utilização, estado dos discos, SMART,
    temperatura e condição dos arranjos.
7.  **Links de internet:** disponibilidade, latência, perda de pacotes e
    resolução DNS, com monitoramento independente por link.
8.  **Bancos de dados:** disponibilidade, conexões, espaço, desempenho e
    indicadores específicos conforme o SGBD.
9.  **Incidentes e notificações:** classificação por severidade,
    deduplicação, histórico, reconhecimento e encaminhamento.
10. **Integração com SIGAV:** intercâmbio de eventos e informações
    operacionais por interfaces autenticadas.

## 3. Arquitetura proposta

A arquitetura será dividida em três camadas.

### 3.1. Coleta e monitoramento

  -----------------------------------------------------------------------
  Componente                          Responsabilidade
  ----------------------------------- -----------------------------------
  Zabbix Server                       Monitoramento central de
                                      infraestrutura, hosts, serviços e
                                      eventos

  Zabbix Agent 2                      Coleta de métricas nos servidores
                                      Linux e Windows compatíveis

  SNMP                                Coleta de informações de switches,
                                      appliances e equipamentos
                                      compatíveis

  ICMP                                Verificação básica de
                                      disponibilidade e latência

  Blackbox Exporter                   Testes externos de HTTP, HTTPS,
                                      TCP, DNS e ICMP

  Prometheus                          Coleta complementar de métricas de
                                      aplicações que exponham endpoints
                                      compatíveis
  -----------------------------------------------------------------------

**Diretriz:** o Zabbix será a ferramenta principal de monitoramento. O
Prometheus deverá ser utilizado apenas quando houver necessidade
concreta de métricas de aplicações ou serviços que se integrem melhor ao
seu modelo. Deve-se evitar duplicidade de coleta sem benefício
operacional.

### 3.2. Visualização

  -----------------------------------------------------------------------
  Componente                          Responsabilidade
  ----------------------------------- -----------------------------------
  Grafana                             Gráficos, indicadores, painéis
                                      técnicos e visualizações históricas

  Painel NOC próprio                  Consolidação de estados,
                                      incidentes, alarmes e informações
                                      do SIGAV

  Interface para TV                   Exibição contínua, com atualização
                                      automática e visão resumida
  -----------------------------------------------------------------------

### 3.3. Aplicação NOC

Tecnologias propostas:

-   **Frontend:** Next.js com TypeScript.
-   **Backend:** NestJS com TypeScript.
-   **Banco da aplicação:** PostgreSQL.
-   **Cache e filas:** Redis, opcional conforme a necessidade.
-   **Atualização em tempo real:** WebSocket ou mecanismo equivalente.
-   **Empacotamento:** Docker Compose.
-   **Publicação:** proxy reverso com HTTPS.

A aplicação própria será responsável pela experiência operacional do
NOC, consolidação dos eventos, gestão de incidentes, integração com o
SIGAV, usuários, permissões e auditoria.

## 4. Integração com o SIGAV

A integração deverá ocorrer preferencialmente por API REST autenticada
e/ou webhooks.

Requisitos:

-   Autenticação entre sistemas por credenciais próprias, tokens ou
    mecanismo equivalente.
-   Comunicação protegida por TLS.
-   Registro de logs de integração, incluindo falhas e tentativas.
-   Identificação única da origem e do evento.
-   Tratamento idempotente para impedir duplicação de eventos.
-   Validação dos dados recebidos antes de persistir ou processar.
-   Política de retentativa para falhas transitórias.
-   Controle de versão dos contratos da API.

O SIGAV deverá permanecer como fonte dos dados operacionais que já
administra. O NOC deverá consumir e consolidar essas informações,
evitando manter cadastros duplicados sem necessidade.

**Não recomendado:** acesso direto da aplicação NOC ao banco de dados do
SIGAV. A integração por API reduz acoplamento e permite controlar
autenticação, autorização, validação e evolução dos sistemas.

A implementação depende da confirmação das APIs, dos eventos disponíveis
e do modelo de autenticação atualmente oferecido pelo SIGAV.

## 5. Modelo de dados da aplicação NOC

Entidades iniciais sugeridas:

  Entidade               Finalidade
  ---------------------- ------------------------------------------------
  `users`                Usuários
  `roles`                Perfis e papéis de acesso
  `locations`            Unidades, locais ou instalações
  `equipment`            Equipamentos monitorados
  `equipment_types`      Tipos de equipamento
  `equipment_groups`     Agrupamentos operacionais
  `interfaces`           Interfaces de rede associadas aos equipamentos
  `monitoring_sources`   Fontes de monitoramento
  `monitoring_status`    Estado consolidado atual
  `monitoring_events`    Eventos recebidos
  `incidents`            Incidentes operacionais
  `incident_history`     Histórico de alterações dos incidentes
  `alarms`               Alarmes e ocorrências
  `maintenance`          Manutenções programadas e realizadas
  `integrations`         Configurações das integrações
  `integration_logs`     Histórico técnico das integrações
  `notifications`        Notificações emitidas
  `audit_logs`           Auditoria de ações dos usuários

### 5.1. Diretrizes de banco de dados

-   Utilizar identificadores UUID quando adequado.
-   Armazenar datas em UTC e converter para o fuso de apresentação.
-   Criar índices para campos de consulta frequente, como estado,
    severidade, equipamento, origem e data.
-   Definir restrições de unicidade para identificadores externos de
    eventos.
-   Implementar idempotência no recebimento de eventos.
-   Definir políticas de retenção e arquivamento.
-   Registrar alterações relevantes em histórico e auditoria.
-   Validar integridade referencial e dependências antes de alterações
    estruturais.

Métricas temporais de alta frequência deverão permanecer
preferencialmente no Zabbix ou Prometheus. O banco da aplicação NOC
deverá armazenar estados consolidados, eventos, incidentes, cadastros
próprios e informações operacionais.

## 6. Severidade e tratamento de eventos

Classificação proposta:

  -----------------------------------------------------------------------
  Nível                   Nome                    Exemplo de uso
  ----------------------- ----------------------- -----------------------
  P1                      Crítico                 Serviço essencial
                                                  indisponível, RAID
                                                  degradado com risco
                                                  elevado ou falha
                                                  generalizada

  P2                      Alto                    Falha relevante com
                                                  impacto operacional
                                                  significativo

  P3                      Médio                   Degradação parcial ou
                                                  falha sem interrupção
                                                  total

  P4                      Baixo                   Aviso, condição
                                                  preventiva ou evento
                                                  informativo
  -----------------------------------------------------------------------

O tratamento deverá considerar:

-   Deduplicação de eventos repetidos.
-   Agrupamento de eventos relacionados.
-   Dependências entre equipamentos e serviços.
-   Período de tolerância para evitar alarmes causados por oscilações
    breves.
-   Reconhecimento e encerramento de incidentes.
-   Histórico de mudanças de estado.
-   Escalonamento e notificações conforme regras configuráveis.

As regras definitivas de severidade e escalonamento deverão ser
homologadas com a equipe responsável pela operação.

## 7. Requisitos específicos de monitoramento

### 7.1. Câmeras e DVRs/NVRs

A verificação por ICMP, isoladamente, não comprova que uma câmera está
operacional.

Sempre que o equipamento permitir, combinar:

-   Ping/ICMP.
-   Disponibilidade de HTTP/HTTPS.
-   Teste de porta TCP.
-   Verificação de RTSP.
-   Estado dos canais.
-   Estado de gravação e armazenamento por API ou recurso do fabricante.

A disponibilidade de verificações avançadas depende dos modelos,
protocolos, credenciais e APIs dos equipamentos.

### 7.2. Discos e RAID

Para servidores Linux, verificar:

-   Estado do array, por exemplo `/dev/md0`, quando utilizado `mdadm`.
-   Quantidade de discos ativos e discos ausentes.
-   Estado degradado ou reconstrução em andamento.
-   Saúde SMART, temperatura e erros dos discos.
-   Espaço livre e percentual de utilização.
-   Estado dos sistemas de arquivos e pontos de montagem.
-   Indicadores de I/O e erros de leitura/escrita.

Para controladoras RAID de hardware, utilizar ferramenta, agente ou
integração compatível com o fabricante e modelo da controladora.

**Atenção:** nenhuma rotina de monitoramento deverá executar limpeza,
formatação, montagem forçada, reconstrução ou alteração de RAID
automaticamente. Ações corretivas em armazenamento exigem diagnóstico e
autorização explícita.

### 7.3. Links de internet

Cada link deverá ser monitorado de forma independente, com:

-   Disponibilidade.
-   Latência.
-   Perda de pacotes.
-   Resolução DNS.
-   Testes para destinos de referência.
-   Histórico de interrupções e degradações.

Os testes devem evitar depender de um único destino externo, para
reduzir falsos positivos.

### 7.4. Bancos de dados

O monitoramento deverá incluir, conforme o SGBD:

-   Disponibilidade e conectividade.
-   Número de conexões.
-   Espaço utilizado.
-   Indicadores de desempenho.
-   Erros relevantes.
-   Estado de replicação, quando aplicável.
-   Execução e resultado de rotinas de backup, quando houver integração
    disponível.

As credenciais de monitoramento deverão ter somente as permissões
estritamente necessárias.

## 8. Infraestrutura e implantação

### 8.1. Ambiente previsto

-   Sistema operacional: Ubuntu Server.
-   Orquestração: Docker Compose.
-   Armazenamento persistente em volumes identificados.
-   Proxy reverso para publicação dos serviços.
-   Acesso web para usuários autorizados.
-   Painel dedicado para TV/monitor.

### 8.2. Serviços previstos

  Serviço/container lógico   Função
  -------------------------- -----------------------------------------
  `noc-frontend`             Interface web
  `noc-backend`              API e regras de negócio
  `noc-postgres`             Banco da aplicação NOC
  `noc-redis`                Cache e filas, se necessário
  `zabbix-server`            Monitoramento central
  `zabbix-web`               Interface administrativa do Zabbix
  `zabbix-db`                Banco dedicado do Zabbix
  `grafana`                  Painéis e gráficos
  `prometheus`               Métricas complementares, se necessárias
  `blackbox`                 Testes externos de disponibilidade
  `nginx`                    Proxy reverso, se escolhido

**Separação de bancos:** o banco do Zabbix e o banco da aplicação NOC
deverão ser independentes em instâncias ou, no mínimo, em bancos e
credenciais separados. Não compartilhar schemas ou credenciais entre as
aplicações.

### 8.3. Organização de diretórios sugerida

``` text
/opt/noc/
├── compose/
│   └── docker-compose.yml
├── config/
│   ├── zabbix/
│   ├── grafana/
│   ├── prometheus/
│   └── blackbox/
├── data/
│   ├── noc-postgres/
│   ├── zabbix-db/
│   ├── grafana/
│   └── prometheus/
├── logs/
├── backups/
└── .env
```

O arquivo `.env` deverá ter permissões restritas e não deverá ser
versionado no Git. Segredos não devem ser incluídos em imagens, arquivos
públicos ou logs.

### 8.4. Dimensionamento preliminar

A referência inicial considerada foi:

-   8 vCPU.
-   16 GB de RAM.
-   SSD para sistema, bancos e dados de monitoramento.
-   HD para dados de retenção ou backup local, conforme análise de I/O e
    confiabilidade.

Esses valores são apenas uma referência preliminar, não um
dimensionamento aprovado. O dimensionamento definitivo depende de CPU
exata, tipo e quantidade de discos, número de hosts, interfaces,
câmeras, frequência de coleta, retenção e serviços já executados no
servidor.

Um HD mecânico pode funcionar em laboratório ou implantação pequena, mas
não é a opção recomendada para os bancos de dados e a escrita contínua
de métricas. Deve-se prever SSD adequado e backup em outro dispositivo
ou local.

## 9. Segurança

Requisitos mínimos:

-   Autenticação individual.
-   Controle de acesso baseado em papéis (RBAC).
-   Contas de leitura para painéis de TV.
-   Tokens e credenciais exclusivos para integrações.
-   SNMPv3 sempre que suportado.
-   TLS/HTTPS nas interfaces e integrações.
-   Segregação de redes entre frontend, backend e monitoramento.
-   Exposição externa somente dos serviços estritamente necessários.
-   Não publicar diretamente PostgreSQL, Redis, Prometheus ou serviços
    internos na internet.
-   Auditoria de ações administrativas e operacionais.
-   Logs sem senhas, tokens ou outros segredos.
-   Backups periódicos e testes de restauração.
-   Atualização controlada das imagens e dependências.
-   Monitoramento da própria plataforma NOC por uma fonte independente
    sempre que possível.

## 10. Painéis operacionais

### 10.1. Visão geral para TV

Exibir de forma resumida:

-   Estado geral da infraestrutura.
-   Quantidade de equipamentos online e offline.
-   Incidentes P1 e P2 ativos.
-   Estado dos links de internet.
-   Estado dos servidores e armazenamento.
-   Alarmes e ocorrências recentes.
-   Horário da última atualização.

### 10.2. Visão de infraestrutura

-   Servidores e serviços.
-   CPU, memória e armazenamento.
-   Estado de discos e RAID.
-   Rede, interfaces e switches.
-   Bancos de dados.

### 10.3. Visão de segurança e ocorrências

-   Câmeras e DVRs/NVRs.
-   Alarmes.
-   Falhas de comunicação.
-   Incidentes abertos.
-   Histórico recente e manutenções.

Os painéis deverão ter atualização automática, indicação clara de dados
desatualizados e acesso restrito conforme o perfil do usuário.

## 11. Plano de implantação por fases

  -----------------------------------------------------------------------
  Fase                    Entrega                 Critério de conclusão
  ----------------------- ----------------------- -----------------------
  1\. Levantamento        Inventário do servidor, Ambiente documentado e
                          rede, equipamentos,     riscos identificados
                          sistemas e dependências 

  2\. Base de             Instalação controlada   Interface acessível e
  monitoramento           do Zabbix e banco       coleta básica validada
                          dedicado                

  3\. Infraestrutura      Monitoramento de        Alertas testados e sem
                          servidores, rede,       falsos positivos
                          discos, RAID e links    relevantes

  4\. Segurança           Integração de câmeras,  Verificações
  eletrônica              DVRs e alarmes          compatíveis homologadas

  5\. Aplicação NOC       API, interface,         Fluxos principais
                          usuários, incidentes e  testados
                          banco próprio           

  6\. Integração SIGAV    API/webhooks e logs de  Eventos recebidos sem
                          integração              duplicidade e com
                                                  autenticação

  7\. Painéis e           Visões para TV, web e   Atualização e
  notificações            notificações            permissões validadas

  8\. Homologação         Testes de falha,        Aceite operacional e
                          recuperação, segurança  documentação final
                          e restauração           
  -----------------------------------------------------------------------

## 12. Validação e critérios de aceite

Antes de considerar a plataforma pronta para produção, validar:

1.  Coleta correta de métricas dos servidores.
2.  Detecção de indisponibilidade e recuperação.
3.  Identificação de disco ou RAID degradado sem executar ações
    destrutivas.
4.  Testes de disponibilidade de câmeras e DVRs compatíveis.
5.  Detecção de falha e recuperação de links.
6.  Recebimento, deduplicação e histórico de eventos.
7.  Autenticação e autorização por perfil.
8.  Integração SIGAV com falhas e retentativas controladas.
9.  Funcionamento dos painéis em navegador e TV.
10. Backup e restauração dos bancos e configurações.
11. Alertas sobre a própria plataforma de monitoramento.
12. Verificação de portas expostas, permissões, segredos e logs.

## 13. Riscos e pontos pendentes

Os seguintes dados precisam ser confirmados antes da implantação:

-   Modelo exato do processador e quantidade de núcleos/threads.
-   Quantidade real de memória disponível.
-   Modelo, tipo, capacidade e estado dos discos.
-   Existência de SSD para sistema e bancos.
-   Versão exata do Ubuntu Server.
-   Serviços e containers já em execução.
-   Portas já utilizadas no host.
-   Topologia de rede e endereçamento.
-   Quantidade de servidores, switches, câmeras, DVRs e links.
-   Fabricantes e modelos dos equipamentos de segurança.
-   SGBDs e versões utilizados.
-   APIs, webhooks e autenticação disponíveis no SIGAV.
-   Requisitos de retenção de métricas, eventos e imagens/logs.
-   Estratégia de backup externo.

Riscos principais:

-   Concorrência por CPU, memória e I/O com aplicações existentes.
-   Desempenho insuficiente em armazenamento mecânico.
-   Falsos alarmes por testes isolados ou destinos externos instáveis.
-   Exposição indevida de interfaces administrativas.
-   Perda de dados por alterações não planejadas em RAID ou volumes.
-   Duplicidade ou perda de eventos na integração entre sistemas.
-   Crescimento do banco e dos históricos sem política de retenção.

## 14. Próxima etapa técnica

Antes de instalar ou alterar qualquer serviço, coletar informações do
host Ubuntu:

``` bash
echo "=== PROCESSADOR ==="
lscpu

echo "=== MEMORIA ==="
free -h

echo "=== DISCOS ==="
lsblk -o NAME,SIZE,TYPE,MODEL,FSTYPE,MOUNTPOINTS

echo "=== ARMAZENAMENTO ==="
df -hT

echo "=== DOCKER ==="
docker --version
docker compose version

echo "=== SISTEMA ==="
cat /etc/os-release
```

Em seguida, inventariar os serviços existentes, sem interrompê-los:

``` bash
echo "=== CONTAINERS ==="
docker ps -a

echo "=== REDES DOCKER ==="
docker network ls

echo "=== PORTAS EM ESCUTA ==="
sudo ss -lntup

echo "=== ARRAYS MDADM ==="
cat /proc/mdstat
```

Os resultados deverão ser analisados antes de definir portas, volumes,
limites de memória, redes Docker, política de retenção e ordem de
implantação.

------------------------------------------------------------------------

## 15. Diretriz final

A solução deverá ser implantada de forma incremental, preservando os
serviços existentes e os dados armazenados. Nenhuma alteração em discos,
RAID, volumes, bancos de dados ou configurações de rede deverá ser
realizada sem inventário, validação de dependências, plano de reversão e
autorização.

O Zabbix será a base de monitoramento; Grafana será a camada de
visualização técnica; a aplicação NOC própria consolidará incidentes e
operações; e o SIGAV será integrado por interfaces autenticadas e
documentadas.
