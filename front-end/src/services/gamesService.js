const API_URL = "http://localhost:3000";

export async function getGames(idUsuario) {
  const response = await fetch(`${API_URL}/games?id_usuario=${idUsuario}`);

  if (!response.ok) {
    throw new Error("Erro ao buscar jogos");
  }

  return await response.json();
}

export async function getGameById(id) {
  const response = await fetch(`${API_URL}/games/${id}`);
  
  if (!response.ok) {
    throw new Error("Erro ao buscar dados do servidor");
  }
  
  return await response.json();
}

export async function iniciarPartida(idJogo) {
  const response = await fetch(`${API_URL}/integracao/jogos/${idJogo}/jogar`, {
    method: "POST",
    headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error);
  }

  return data;
}

async function enviarJogo(metodo, caminho, dados) {
  const response = await fetch(`${API_URL}/games${caminho}`, {
    method: metodo,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("token")}`,
    },
    body: dados ? JSON.stringify(dados) : undefined,
  });

  if (response.status === 204) {
    return null;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error);
  }

  return data;
}

export const criarJogo = (dados) => enviarJogo("POST", "", dados);

export const atualizarJogo = (id, dados) => enviarJogo("PUT", `/${id}`, dados);

export const excluirJogo = (id) => enviarJogo("DELETE", `/${id}`);
