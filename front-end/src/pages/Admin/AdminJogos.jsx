import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Pencil, Plus, Trash2 } from "lucide-react";

import Layout from "../../components/Layout/Layout";
import { getPerfilUsuario } from "../../utils/perfil";
import {
  atualizarJogo,
  criarJogo,
  excluirJogo,
  getGameById,
  getGames,
} from "../../services/gamesService";
import styles from "./adminJogos.module.css";

const FORM_VAZIO = {
  titulo: "",
  descricao: "",
  tempo_estimado: "",
  faixa_etaria: "",
  quantidade_jogadores: "",
  url_recurso: "",
  url_status: "",
  url_imagem: "",
};

const CAMPOS = [
  { nome: "titulo", label: "Título *", obrigatorio: true },
  { nome: "descricao", label: "Descrição", tipo: "textarea" },
  { nome: "tempo_estimado", label: "Tempo estimado (min)", tipo: "number" },
  { nome: "faixa_etaria", label: "Faixa etária", placeholder: "10+ anos" },
  { nome: "quantidade_jogadores", label: "Jogadores", tipo: "number" },
  { nome: "url_recurso", label: "URL do jogo (recebe o POST) *", obrigatorio: true, placeholder: "https://meujogo.com/jogar" },
  { nome: "url_status", label: "URL de status", placeholder: "https://meujogo.com/status" },
  { nome: "url_imagem", label: "URL da imagem" },
];

// Campos vazios viram null para limpar o valor no banco
function montarDados(form) {
  return Object.fromEntries(
    Object.entries(form).map(([nome, valor]) => [nome, String(valor).trim() === "" ? null : valor])
  );
}

export default function AdminJogos() {
  const [jogos, setJogos] = useState([]);
  const [form, setForm] = useState(FORM_VAZIO);
  const [editandoId, setEditandoId] = useState(null);
  const [mensagem, setMensagem] = useState(null);
  const [salvando, setSalvando] = useState(false);

  const isAdmin = getPerfilUsuario() === "admin";

  async function carregarJogos() {
    try {
      setJogos(await getGames(localStorage.getItem("id_user")));
    } catch (error) {
      setMensagem({ tipo: "erro", texto: error.message });
    }
  }

  useEffect(() => {
    if (isAdmin) {
      carregarJogos();
    }
  }, [isAdmin]);

  useEffect(() => {
    if (mensagem) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [mensagem]);

  if (!isAdmin) {
    return <Navigate to="/home" replace />;
  }

  function limparForm() {
    setForm(FORM_VAZIO);
    setEditandoId(null);
  }

  async function handleEditar(id) {
    setMensagem(null);

    try {
      const jogo = await getGameById(id);
      setForm(Object.fromEntries(Object.keys(FORM_VAZIO).map((nome) => [nome, jogo[nome] ?? ""])));
      setEditandoId(id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setMensagem({ tipo: "erro", texto: error.message });
    }
  }

  async function handleExcluir(jogo) {
    const confirmou = window.confirm(
      `Excluir "${jogo.titulo}"? As partidas e pontuações desse jogo também serão apagadas.`
    );

    if (!confirmou) {
      return;
    }

    try {
      await excluirJogo(jogo.id_jogo);

      if (editandoId === jogo.id_jogo) {
        limparForm();
      }

      setMensagem({ tipo: "sucesso", texto: `"${jogo.titulo}" foi excluído.` });
      carregarJogos();
    } catch (error) {
      setMensagem({ tipo: "erro", texto: error.message });
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMensagem(null);
    setSalvando(true);

    try {
      const dados = montarDados(form);
      const jogo = editandoId ? await atualizarJogo(editandoId, dados) : await criarJogo(dados);

      setMensagem({
        tipo: "sucesso",
        texto: editandoId ? `"${jogo.titulo}" foi atualizado.` : `"${jogo.titulo}" foi cadastrado.`,
      });
      limparForm();
      carregarJogos();
    } catch (error) {
      setMensagem({ tipo: "erro", texto: error.message });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Layout activePage="admin" theme="light">
      <main className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>Gerenciar jogos</h1>
            <p className={styles.subtitle}>Cadastre, edite e remova os jogos conectados à Lúdica.</p>
          </div>

          {editandoId && (
            <button type="button" className={styles.secondaryButton} onClick={limparForm}>
              <Plus size={18} /> Novo jogo
            </button>
          )}
        </header>

        {mensagem && (
          <p className={mensagem.tipo === "erro" ? styles.erro : styles.sucesso}>{mensagem.texto}</p>
        )}

        <div className={styles.grid}>
          <form className={styles.card} onSubmit={handleSubmit}>
            <h2 className={styles.sectionTitle}>{editandoId ? "Editar jogo" : "Novo jogo"}</h2>

            {CAMPOS.map(({ nome, label, tipo, obrigatorio, placeholder }) => (
              <label key={nome} className={styles.field}>
                <span>{label}</span>

                {tipo === "textarea" ? (
                  <textarea
                    rows={3}
                    value={form[nome]}
                    onChange={(e) => setForm({ ...form, [nome]: e.target.value })}
                  />
                ) : (
                  <input
                    type={tipo ?? "text"}
                    min={tipo === "number" ? 1 : undefined}
                    required={obrigatorio}
                    placeholder={placeholder}
                    value={form[nome]}
                    onChange={(e) => setForm({ ...form, [nome]: e.target.value })}
                  />
                )}
              </label>
            ))}

            <p className={styles.hint}>
              Se a URL de status ficar vazia, a Lúdica usa a URL do jogo para saber se ele está no ar.
            </p>

            <div className={styles.actions}>
              <button type="submit" className={styles.primaryButton} disabled={salvando}>
                {salvando ? "Salvando..." : editandoId ? "Salvar alterações" : "Cadastrar jogo"}
              </button>

              {editandoId && (
                <button type="button" className={styles.secondaryButton} onClick={limparForm}>
                  Cancelar
                </button>
              )}
            </div>
          </form>

          <section className={styles.card}>
            <h2 className={styles.sectionTitle}>Jogos cadastrados ({jogos.length})</h2>

            {jogos.length === 0 ? (
              <p className={styles.empty}>Nenhum jogo cadastrado.</p>
            ) : (
              <ul className={styles.lista}>
                {jogos.map((jogo) => (
                  <li
                    key={jogo.id_jogo}
                    className={`${styles.item} ${editandoId === jogo.id_jogo ? styles.itemAtivo : ""}`}
                  >
                    <div className={styles.itemInfo}>
                      <Link to={`/games/${jogo.id_jogo}`} className={styles.itemTitulo}>
                        {jogo.titulo}
                      </Link>
                      <small>{jogo.descricao}</small>
                    </div>

                    <div className={styles.itemAcoes}>
                      <button
                        type="button"
                        title="Editar"
                        aria-label={`Editar ${jogo.titulo}`}
                        onClick={() => handleEditar(jogo.id_jogo)}
                      >
                        <Pencil size={18} />
                      </button>
                      <button
                        type="button"
                        title="Excluir"
                        aria-label={`Excluir ${jogo.titulo}`}
                        className={styles.excluir}
                        onClick={() => handleExcluir(jogo)}
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </Layout>
  );
}
