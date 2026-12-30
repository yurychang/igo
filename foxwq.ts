// 野狐圍棋公開棋譜查詢。介面未經官方文件化，回應格式可能無預警變動
export type FoxGame = {
  id: string;
  black: string;
  white: string;
  time: string;
  title: string;
  moves: number;
  winner: "B" | "W" | "";
};
type Fetch = (
  url: string,
  init: { signal: AbortSignal; redirect: "error" },
) => Promise<Response>;

const records = "https://h5.foxwq.com/yehuDiamond/chessbook_local/";
const maxSize = 4 * 1024 * 1024;

async function request(fetch: Fetch, url: string) {
  let text: string;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
    if (!response.ok) throw Error("HTTP " + response.status);
    text = await response.text();
  } catch {
    throw Error("無法連線到野狐圍棋，請稍後再試");
  }
  if (Buffer.byteLength(text) > maxSize) throw Error("野狐回應超過 4 MB");
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw Error("野狐回應格式錯誤");
  }
}

export async function listGames(
  fetch: Fetch,
  name: unknown,
): Promise<FoxGame[]> {
  if (typeof name !== "string" || !name.trim() || name.length > 40)
    throw Error("請輸入野狐暱稱");
  const user = await request(
    fetch,
    "https://newframe.foxwq.com/cgi/QueryUserInfoPanel?srcuid=0&username=" +
      encodeURIComponent(name.trim()),
  );
  const uid = String(user.uid ?? "");
  if (user.result !== 0 || !/^[1-9]\d*$/.test(uid))
    throw Error("找不到這個野狐暱稱");
  const data = await request(
    fetch,
    records +
      `YHWQFetchChessList?srcuid=0&dstuid=${uid}&type=1&lastcode=0&uin=${uid}&RelationTag=0`,
  );
  if (data.result !== 0 || !Array.isArray(data.chesslist))
    throw Error("無法取得野狐棋譜清單");
  return (data.chesslist as Record<string, unknown>[]).map((g) => ({
    id: String(g.chessid),
    black: String(g.blacknick),
    white: String(g.whitenick),
    time: String(g.starttime),
    title: String(g.title ?? ""),
    moves: Number(g.movenum),
    winner: g.winner === 1 ? "B" : g.winner === 2 ? "W" : "",
  }));
}

export async function fetchGame(fetch: Fetch, id: unknown) {
  if (typeof id !== "string" || !/^\d{1,30}$/.test(id))
    throw Error("棋譜編號錯誤");
  const data = await request(fetch, records + "YHWQFetchChess?chessid=" + id);
  if (data.result !== 0 || typeof data.chess !== "string" || !data.chess)
    throw Error("無法取得這盤棋譜");
  // 部分棋譜把換行寫成字面上的 \r\n，原樣保留會讓屬性之間無法解析
  return data.chess.replace(/(\\\\)|(\\r\\n|\\n|\\r)/g, (_, escaped) =>
    escaped ? escaped : "\n",
  );
}
