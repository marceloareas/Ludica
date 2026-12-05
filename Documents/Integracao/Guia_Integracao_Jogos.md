# Guia de Integração de Jogos com a Lúdica

Este guia é para quem desenvolve um jogo que vai ser aberto pela Lúdica. Ele explica o que a Lúdica envia para o jogo, o que o jogo precisa validar e como o jogo devolve a pontuação da partida.

## 1. Visão geral

```
 Aluno clica em "Jogar" na Lúdica
            │
            ▼
 Lúdica faz GET na URL de status do jogo ── sem resposta ──► "Não foi possível se conectar ao jogo. Tente mais tarde."
            │ 200 OK
            ▼
 IDA    Lúdica ── POST (tipo_usuario, email, gamertag, hash) ──► Jogo
                                                                  │  confere o hash
                                                                  │  aluno joga
 VOLTA  Lúdica ◄── POST (jogo, gamertag, data, pontos, tempo, hash) ── Jogo
            │
            ▼
 Lúdica grava a partida no histórico e soma a pontuação no ranking
```

O jogo precisa implementar três coisas:

| # | O quê | Quem chama |
|---|---|---|
| 1 | `GET /status` respondendo `200` | Lúdica, antes de cada partida |
| 2 | Uma rota que recebe o `POST` da ida | Navegador do aluno, enviado pela Lúdica |
| 3 | Um `POST` para a Lúdica com o resultado | O jogo, no fim da partida |

## 2. Seeds e hash

Toda comunicação é conferida com um **hash SHA-256** de uma *seed*. Os dois lados geram o hash pela mesma regra e comparam: `hashGerado == hashRecebido`.

| Sentido | Seed |
|---|---|
| Ida (Lúdica → jogo)   | `LUD1C@-NOMEJOGO-JOGAR-GAMERTAG-DDMMYYYY` |
| Volta (jogo → Lúdica) | `LUD1C@-NOMEJOGO-JOGOU-GAMERTAG-DDMMYYYY` |

| Parte | Regra | Exemplo |
|---|---|---|
| `LUD1C@` | Prefixo fixo (com o número 1 e a arroba) | `LUD1C@` |
| `NOMEJOGO` | Título do jogo cadastrado na Lúdica, em maiúsculas, sem acentos, sem espaços e sem símbolos | `Palavras Cruzadas` → `PALAVRASCRUZADAS` |
| `JOGAR` / `JOGOU` | `JOGAR` na ida, `JOGOU` na volta | `JOGAR` |
| `GAMERTAG` | Gamertag do jogador, exatamente como a Lúdica enviou | `alice` |
| `DDMMYYYY` | Data de hoje no horário de Brasília (`America/Sao_Paulo`): dia, mês e ano com 4 dígitos, sem separador | `11112026` (11/11/2026) |

**Hash** = SHA-256 da seed em UTF-8, em **hexadecimal minúsculo** (64 caracteres).

Exemplo:

```
seed: LUD1C@-PALAVRASCRUZADAS-JOGAR-alice-11112026
hash: 453b912a88e7156c1f89aea5397d7ff25e97f1ad2ed06ae8cdf751ee40dc58be

seed: LUD1C@-PALAVRASCRUZADAS-JOGOU-alice-11112026
hash: 61a7821879f642daaf4eadbbac6a5ad5dfaad422f568087f44caca01aeeac1f0
```

Como a data faz parte da seed, o hash só vale no dia em que foi gerado.

> Use esses dois exemplos para testar a sua função de hash: com a mesma seed, o resultado tem que ser idêntico.

## 3. Status do jogo

Antes de mandar o aluno, a Lúdica faz:

```
GET {url_status}
```

- Responda `200` em até **3 segundos**. O corpo é livre, por exemplo `{ "status": "online" }`.
- Qualquer outra situação (timeout, erro de rede, status diferente de 2xx) faz a Lúdica mostrar ao aluno **"Não foi possível se conectar ao jogo. Tente mais tarde."**, e o aluno não é enviado.
- Se o jogo não informar uma URL de status, a Lúdica usa a própria URL do jogo.

## 4. Ida: o jogo recebe o jogador

A Lúdica abre a URL do jogo com um **POST de formulário** (`application/x-www-form-urlencoded`), feito pelo navegador do aluno. Os campos vão nesta ordem:

| # | Campo | Tipo | Exemplo | Descrição |
|---|---|---|---|---|
| 1 | `tipo_usuario` | texto | `aluno` | `aluno` ou `administrador` (partida de teste) |
| 2 | `email` | texto | `alice@email.com` | E-mail do jogador |
| 3 | `gamertag` | texto | `alice` | Identificador do jogador; usar na seed e na volta |
| 4 | `hash` | texto (64) | `453b912a...58be` | SHA-256 da seed `JOGAR` |
| 5 | `jogo` | texto | `PALAVRASCRUZADAS` | `NOMEJOGO` usado na seed |
| 6 | `data` | `DDMMYYYY` | `11112026` | Data usada na seed |
| 7 | `url_retorno` | URL | `http://localhost:3000/integracao/resultados` | Para onde enviar o resultado |

Professores não jogam, e a Lúdica nunca envia `tipo_usuario = professor`.

**O que o jogo deve fazer:**

1. Montar a seed `LUD1C@-{NOMEJOGO}-JOGAR-{gamertag}-{data de hoje}`, usando o **seu próprio** `NOMEJOGO` e a **sua** data de hoje, sem confiar nos campos `jogo` e `data` recebidos.
2. Gerar o SHA-256 e comparar com o `hash` recebido.
3. Se for igual, liberar a partida. Guarde `gamertag` e `url_retorno` para usar na volta.
4. Se for diferente, **não** liberar a partida e mostrar uma mensagem de erro (por exemplo, "Acesso inválido. Entre pela Lúdica."). Responder `401` é o recomendado.

A resposta da ida é a **página do jogo** (HTML), porque quem recebe é o navegador do aluno.

## 5. Volta: o jogo envia o resultado

No fim da partida, o jogo envia:

```
POST {url_retorno}
Content-Type: application/json
```

Campos, nesta ordem:

| # | Campo | Tipo | Exemplo | Regra |
|---|---|---|---|---|
| 1 | `jogo` | texto | `PALAVRASCRUZADAS` | O mesmo `NOMEJOGO` da seed |
| 2 | `gamertag` | texto | `alice` | A gamertag recebida na ida |
| 3 | `data` | `DDMMYYYY` | `11112026` | Data de hoje, a mesma usada na seed |
| 4 | `pontos` | inteiro ≥ 0 | `750` | Pontuação da partida |
| 5 | `tempo_segundos` | inteiro ≥ 0 | `180` | Duração da partida em segundos |
| 6 | `hash` | texto (64) | `61a78218...c1f0` | SHA-256 da seed `JOGOU` |

Exemplo de corpo:

```json
{
  "jogo": "PALAVRASCRUZADAS",
  "gamertag": "alice",
  "data": "11112026",
  "pontos": 750,
  "tempo_segundos": 180,
  "hash": "61a7821879f642daaf4eadbbac6a5ad5dfaad422f568087f44caca01aeeac1f0"
}
```

Também é aceito o mesmo conteúdo como formulário (`application/x-www-form-urlencoded`).

### Respostas da Lúdica

Toda resposta é JSON.

**`201 Created`**: resultado registrado.

```json
{
  "mensagem": "Resultado registrado",
  "jogo": "PALAVRASCRUZADAS",
  "gamertag": "alice",
  "partida": {
    "id_historico": 22,
    "pontos_obtidos": 750,
    "tempo_segundos": 180,
    "data_partida": "2026-11-11T12:14:54.012Z"
  }
}
```

**Erros**: o corpo sempre é `{ "error": "mensagem" }`.

| Status | `error` | Causa | O que fazer |
|---|---|---|---|
| `400` | `Campos obrigatórios: jogo, gamertag, data, pontos, tempo_segundos e hash` | Faltou algum campo | Corrigir o envio |
| `400` | `pontos e tempo_segundos devem ser inteiros maiores ou iguais a zero` | Número inválido | Enviar inteiros, sem casas decimais |
| `401` | `Hash inválido` | Seed ou hash montados errado | Conferir a seed com os exemplos da seção 2 |
| `401` | `Hash expirado` | A data não é a de hoje | Usar a data atual de Brasília |
| `403` | `Professor não participa de partidas` | Gamertag de professor | Não enviar |
| `404` | `Jogo não encontrado` | `NOMEJOGO` não bate com nenhum jogo cadastrado | Conferir o título cadastrado na Lúdica |
| `404` | `Usuário não encontrado` | Gamertag não existe | Usar a gamertag recebida na ida |

Depois de enviar, mostre ao aluno o resultado e um link para voltar à Lúdica.

## 6. Cadastro do jogo na Lúdica

O administrador da Lúdica cadastra o jogo em **Gerenciar jogos**. Envie para ele:

| Informação | Obrigatória | Observação |
|---|---|---|
| Título | Sim | Gera o `NOMEJOGO` (ex.: `Quiz de História` → `QUIZDEHISTORIA`) e não pode repetir |
| URL do jogo | Sim | Rota que recebe o POST da ida |
| URL de status | Recomendada | Rota do `GET /status` |
| Descrição, tempo estimado, faixa etária, jogadores, imagem | Não | Aparecem na página do jogo |

> Se o título for alterado na Lúdica, o `NOMEJOGO` muda junto, e o jogo precisa atualizar a constante dele.

## 7. Checklist para o jogo

- [ ] `GET /status` responde `200` em menos de 3 segundos
- [ ] A função de hash gera exatamente os exemplos da seção 2
- [ ] A ida recalcula o hash com o `NOMEJOGO` e a data do próprio jogo
- [ ] Hash diferente bloqueia a partida
- [ ] A volta envia os 6 campos, com `pontos` e `tempo_segundos` inteiros
- [ ] A volta trata `201` (sucesso) e os erros `4xx`
- [ ] Ao final, o aluno tem um link para voltar à Lúdica

## 8. Como testar

1. Suba a Lúdica com o seed. O jogo **Palavras Cruzadas** (G005) aponta para `http://localhost:4000`.
2. Rode o seu jogo na porta 4000, ou peça ao admin para cadastrar o seu jogo com a URL dele.
3. Importe no Postman `tests/postman/Ludica_Integracao.postman_collection.json`:
    - a pasta **1. Integração - ida e volta** faz login → status → ida → jogo confere o hash → volta → histórico;
    - a pasta **2. Integração - erros** cobre jogo fora do ar, hash inválido, hash expirado e campos faltando.

## Anexo: rotas internas da Lúdica

Usadas pelo front-end da Lúdica. O jogo não precisa chamar.

| Rota | Autenticação | Função |
|---|---|---|
| `GET /integracao/jogos/:id/status` | não | `{ jogo, disponivel, mensagem? }` |
| `POST /integracao/jogos/:id/jogar` | JWT do aluno | Gera os campos da ida. `503` se o jogo estiver fora do ar, `403` para professor |
| `POST /integracao/resultados` | hash `JOGOU` | Recebe a volta (seção 5) |
