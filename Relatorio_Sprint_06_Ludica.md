# Relatório de Acompanhamento — Sprint 06

**Disciplina:** Projetos e Configuração de Sistemas  
**Projeto:** Lúdica — Plataforma de Aprendizagem Lúdica  
**Sprint:** Sprint 06 — Integração com jogos externos e gestão de jogos pelo Administrador  
**Data da apresentação:** 11/11/2026

**Integrantes:**

- Lucas Alves Bittencourt
- João Victor
- Patricia Sales Mansano

---

## 1. Objetivo da Sprint

Definir e implementar a comunicação entre o Lúdica e os jogos externos, permitindo que o aluno seja enviado ao jogo e que o jogo devolva o resultado da partida. A Sprint também incluiu o CRUD de jogos no perfil do Administrador e a verificação do ranking dos amigos e do histórico de partidas.

As alterações realizadas nesta Sprint estão disponíveis na branch:

```text
feat/parte-sprint3
```

---

## 2. Atividades planejadas

As atividades definidas para a Sprint foram:

1. Definir as APIs de comunicação com os jogos: parâmetros enviados, formato e ordem, utilizando as seeds:
   - `LUD1C@-NOMEJOGO-JOGAR-GAMERTAG-DATA`
   - `LUD1C@-NOMEJOGO-JOGOU-GAMERTAG-DATA`
2. Exibir a mensagem "Não foi possível se conectar ao jogo. Tente mais tarde." quando o jogo estiver fora do ar ou indisponível.
3. Definir o formato da API que receberá o resultado de uma partida jogada.
4. Implementar, no perfil do Administrador, o CRUD de um novo jogo.
5. Verificar o ranking dos amigos e o histórico de partidas.

---

# 3. Atividades realizadas

## 3.1 Fluxo de comunicação com os jogos

A comunicação foi dividida em três etapas:

```text
Aluno clica em "Jogar"
        │
        ▼
Lúdica verifica se o jogo está no ar ── não ──► mensagem de indisponibilidade
        │ sim
        ▼
IDA     Lúdica ── POST (tipo_usuario, email, gamertag, hash) ──► Jogo
                                                                   │ partida
VOLTA   Lúdica ◄── POST (jogo, gamertag, data, pontos, tempo, hash) ── Jogo
        │
        ▼
Partida registrada no histórico e pontuação somada ao ranking
```

Foram criados no back-end:

```text
services/integracaoService.js
controllers/integracaoController.js
routes/integracaoRoutes.js
```

com as rotas:

| Rota | Função |
|---|---|
| `GET /integracao/jogos/:id/status` | Informa se o jogo está disponível |
| `POST /integracao/jogos/:id/jogar` | Gera os dados de entrada da partida (exige login) |
| `POST /integracao/resultados` | Recebe o resultado enviado pelo jogo |

---

## 3.2 Seeds e hash

Cada mensagem é conferida por meio de um hash gerado a partir de uma seed. Os dois lados geram o hash pela mesma regra e comparam os valores:

```text
hashGerado == hashRecebido
```

| Sentido | Seed |
|---|---|
| Ida (Lúdica → jogo) | `LUD1C@-NOMEJOGO-JOGAR-GAMERTAG-DDMMAAAA` |
| Volta (jogo → Lúdica) | `LUD1C@-NOMEJOGO-JOGOU-GAMERTAG-DDMMAAAA` |

Regras adotadas:

- **NOMEJOGO:** título do jogo em maiúsculas, sem acentos e sem espaços (`Palavras Cruzadas` → `PALAVRASCRUZADAS`);
- **GAMERTAG:** Gamertag do jogador;
- **DDMMAAAA:** data atual no horário de Brasília, no formato utilizado no exemplo apresentado em aula;
- **hash:** SHA-256 da seed, em hexadecimal.

Exemplo:

```text
seed: LUD1C@-PALAVRASCRUZADAS-JOGAR-alice-11112026
hash: 453b912a88e7156c1f89aea5397d7ff25e97f1ad2ed06ae8cdf751ee40dc58be
```

Como a data faz parte da seed, o hash é válido apenas no dia em que foi gerado. As seeds de ida e de volta são diferentes, de modo que o hash de entrada não pode ser reutilizado para enviar um resultado.

---

## 3.3 API de ida

Ao clicar em **Jogar**, o front-end solicita os dados da partida e os envia ao jogo por **POST de formulário**, na seguinte ordem:

| # | Campo | Exemplo |
|---|---|---|
| 1 | `tipo_usuario` | `aluno` |
| 2 | `email` | `alice@email.com` |
| 3 | `gamertag` | `alice` |
| 4 | `hash` | SHA-256 da seed `JOGAR` |
| 5 | `jogo` | `PALAVRASCRUZADAS` |
| 6 | `data` | `11112026` |
| 7 | `url_retorno` | endereço da API de resultados |

O jogo deve recalcular o hash com o próprio nome e a data atual e liberar a partida apenas quando o valor for igual ao recebido.

O Professor não participa de partidas, e a solicitação é recusada com `403 Forbidden`. As partidas do Administrador são tratadas como ambiente de teste.

---

## 3.4 API de retorno (resultado da partida)

Ao final da partida, o jogo envia:

```text
POST /integracao/resultados
```

com os campos:

| # | Campo | Regra |
|---|---|---|
| 1 | `jogo` | NOMEJOGO utilizado na seed |
| 2 | `gamertag` | Gamertag recebida na ida |
| 3 | `data` | Data atual (DDMMAAAA) |
| 4 | `pontos` | Inteiro maior ou igual a zero |
| 5 | `tempo_segundos` | Inteiro maior ou igual a zero |
| 6 | `hash` | SHA-256 da seed `JOGOU` |

Em caso de sucesso, o Lúdica responde `201 Created`, registra a partida em `historico_partida` e soma os pontos em `pontuacao`.

As respostas de erro seguem o formato `{ "error": "mensagem" }`:

| Status | Situação |
|---|---|
| `400` | Campo ausente ou valores numéricos inválidos |
| `401` | Hash inválido ou expirado |
| `403` | Gamertag de Professor |
| `404` | Jogo ou usuário não encontrado |

---

## 3.5 Mensagem de jogo indisponível

Antes de enviar o aluno ao jogo, o Lúdica consulta o endereço de status do jogo, com limite de 3 segundos.

Caso o jogo não responda, o back-end retorna `503 Service Unavailable` e a tela do jogo exibe:

```text
Não foi possível se conectar ao jogo. Tente mais tarde.
```

O aluno não é redirecionado nesse caso.

Para permitir esse controle, foi adicionada à tabela `jogo` a coluna:

```sql
url_status VARCHAR(255)
```

Os jogos de exemplo do seed (Math Challenge, Memory Master, Typing Speed e Xadrez) passaram a apontar para endereços inexistentes, servindo como casos de jogo indisponível.

---

## 3.6 Registro do tempo da partida

Foi adicionada à tabela `historico_partida` a coluna:

```sql
tempo_segundos INT
```

O tempo enviado pelo jogo passa a ser armazenado e exibido no histórico da tela de detalhamento do jogo.

---

## 3.7 CRUD de jogos no perfil do Administrador

O back-end de jogos foi ampliado. Antes, existia apenas a criação, sem controle de acesso.

| Rota | Função | Acesso |
|---|---|---|
| `GET /games` e `GET /games/:id` | Consulta | Público |
| `POST /games` | Cadastro | Administrador |
| `PUT /games/:id` | Edição | Administrador |
| `DELETE /games/:id` | Exclusão | Administrador |

Também foram implementadas as seguintes regras:

- título e URL do jogo obrigatórios;
- validação dos campos numéricos;
- impedimento de jogos com o mesmo NOMEJOGO, pois o nome identifica o jogo na seed (`409 Conflict`);
- geração automática do código do jogo (`G006`, `G007`...);
- registro do Administrador autenticado como criador;
- exclusão do jogo junto com suas partidas e pontuações, em uma transação.

No front-end, foi criada a tela **Gerenciar jogos**, acessível apenas pelo Administrador por meio da Navbar, contendo:

- formulário de cadastro e edição;
- lista dos jogos cadastrados;
- ações de editar e excluir, com confirmação antes da exclusão;
- mensagens de sucesso e erro.

---

## 3.8 Verificação do ranking dos amigos e do histórico

O **ranking dos amigos** foi verificado e encontra-se funcional, exibindo o usuário e seus amigos com pontuação e quantidade de partidas.

Na verificação do **histórico de partidas**, foram encontrados e corrigidos dois problemas:

- a rota `GET /history/:id_usuario` utilizava uma função inexistente no service;
- a rota `GET /history/game/:id_jogo` não era alcançada, pois a rota `/:id_usuario` era declarada antes.

Também foi criada a consulta do histórico completo do aluno, contendo nome do jogo, pontos, tempo e data.

---

## 3.9 Jogo de exemplo

Para validar a integração, foi criado um jogo de exemplo na pasta:

```text
jogo-exemplo/
```

O jogo:

- responde ao endereço de status;
- recebe a ida e confere o hash;
- permite simular o fim da partida;
- envia o resultado ao Lúdica e exibe a resposta recebida.

O jogo foi incluído no Docker Compose e cadastrado no seed como **Palavras Cruzadas**.

---

## 3.10 Testes no Postman

Foi criada uma collection do Postman com 27 requisições e 39 verificações automáticas, organizada em:

1. integração — ida e volta;
2. integração — erros;
3. CRUD de jogos do Administrador;
4. histórico e ranking dos amigos.

O hash da volta é calculado automaticamente pela própria collection. As respostas obtidas nos testes foram registradas em cada requisição.

---

## 3.11 Guia de integração para os jogos

Foi elaborado o documento **Guia de Integração de Jogos com a Lúdica**, destinado aos desenvolvedores dos jogos. Ele descreve:

- o formato das seeds e do hash, com exemplos para conferência;
- o endereço de status;
- os campos recebidos na ida e o que o jogo deve validar;
- os campos que o jogo deve enviar na volta e as respostas do Lúdica;
- as informações necessárias para o cadastro do jogo pelo Administrador;
- um checklist de integração.

O documento está disponível em `Documents/Integracao`.

---

## 3.12 Ajuste na Loja

Os textos dos itens da Loja estavam ilegíveis, por herdarem a cor branca do layout sobre cartões brancos. O contraste foi corrigido, e o ícone de moeda foi substituído por um ícone compatível com todos os sistemas.

---

# 4. Dificuldades encontradas

## 4.1 Definição do formato da seed

Foi necessário conciliar o formato descrito nas atividades com o exemplo apresentado em aula, principalmente quanto ao formato da data. A data foi padronizada como `DDMMAAAA`.

## 4.2 Detecção de jogo indisponível

Os jogos do seed utilizavam domínios existentes na internet, o que fazia o Lúdica considerá-los disponíveis. Os endereços foram substituídos por domínios inexistentes.

## 4.3 Atualização do banco de dados

Bancos criados em versões anteriores não recebiam as novas colunas automaticamente, pois o `init.sql` é executado apenas na criação do banco. Foi necessário recriar o banco antes da execução do seed.

## 4.4 Testes entre computadores diferentes

No ambiente atual, o Lúdica e os jogos são acessados por `localhost`. Para que jogos de outros grupos, executados em outros computadores, se comuniquem com o Lúdica, será necessário configurar endereços acessíveis na rede.

---

# 5. Situação ao final da Sprint

Ao final da Sprint 6, foram realizadas:

- definição e implementação das APIs de ida e de retorno;
- utilização das seeds `JOGAR` e `JOGOU` com hash SHA-256;
- exibição da mensagem de jogo indisponível;
- registro do tempo da partida;
- CRUD de jogos no perfil do Administrador;
- verificação do ranking dos amigos;
- correção e ampliação do histórico de partidas;
- criação do jogo de exemplo;
- criação da collection de testes no Postman;
- elaboração do guia de integração para os jogos;
- correção da legibilidade da Loja.

---

# 6. Próximas atividades

## 6.1 Integração com os jogos dos grupos

- disponibilizar o guia de integração aos grupos responsáveis pelos jogos;
- validar a ida e a volta com cada jogo.


## 6.2 Trabalhos futuros

Permanecem no planejamento:

- visualização de perfis dos amigos;
- sistema de conquistas.

---

# 7. Conclusão

A Sprint 6 concentrou-se na comunicação entre o Lúdica e os jogos externos.

Foram definidos os parâmetros, o formato e a ordem das mensagens de ida e de retorno, com validação por hash baseado nas seeds `JOGAR` e `JOGOU`. A aplicação passou a tratar jogos indisponíveis, a registrar o tempo das partidas e a permitir que o Administrador gerencie os jogos.

O ranking dos amigos foi verificado, o histórico de partidas foi corrigido e a integração foi validada com um jogo de exemplo e com testes no Postman. O guia de integração permite que os grupos adaptem seus jogos ao Lúdica.


