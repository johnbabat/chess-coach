import { BotMoveResponse, GameStateDto, PromotionPiece } from "./types";

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const DEFAULT_BASE_URL = "/api";

async function requestJson<T>(
  fetchFn: FetchLike,
  url: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetchFn(url, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const errMsg =
      typeof parsed === "object" &&
      parsed !== null &&
      "error" in parsed &&
      typeof (parsed as { error: unknown }).error === "string"
        ? (parsed as { error: string }).error
        : `Request failed with HTTP ${res.status}`;
    throw new ApiError(errMsg, res.status);
  }

  return parsed as T;
}

export function createChessApiClient(
  baseUrl = DEFAULT_BASE_URL,
  fetchFn: FetchLike = globalThis.fetch.bind(globalThis)
) {
  const base = baseUrl.replace(/\/+$/, "");

  return {
    checkHealth(): Promise<{ ok: boolean; engine: string; milestone: string }> {
      return requestJson(fetchFn, `${base}/health`);
    },

    getState(): Promise<GameStateDto> {
      return requestJson(fetchFn, `${base}/state`);
    },

    newGame(fen?: string): Promise<GameStateDto> {
      return requestJson(fetchFn, `${base}/new`, {
        method: "POST",
        body: JSON.stringify(fen ? { fen } : {})
      });
    },

    loadFen(fen: string): Promise<GameStateDto> {
      return requestJson(fetchFn, `${base}/fen`, {
        method: "POST",
        body: JSON.stringify({ fen })
      });
    },

    submitMove(move: {
      from: string;
      to: string;
      promotion?: PromotionPiece;
    }): Promise<GameStateDto> {
      return requestJson(fetchFn, `${base}/move`, {
        method: "POST",
        body: JSON.stringify(move)
      });
    },

    requestBotMove(depth = 3): Promise<BotMoveResponse> {
      return requestJson(fetchFn, `${base}/bot-move`, {
        method: "POST",
        body: JSON.stringify({ depth })
      });
    },

    undoMoves(count = 1): Promise<GameStateDto> {
      return requestJson(fetchFn, `${base}/undo`, {
        method: "POST",
        body: JSON.stringify({ count })
      });
    }
  };
}

export const chessApi = createChessApiClient();
