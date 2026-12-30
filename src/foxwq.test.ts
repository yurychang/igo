import { expect, test, vi } from "vitest";
import { fetchGame, listGames } from "../foxwq";

const reply = (...bodies: unknown[]) => {
  const fetch = vi.fn(async (_url: string) => new Response("{}"));
  for (const body of bodies)
    fetch.mockResolvedValueOnce(new Response(JSON.stringify(body)));
  return fetch;
};

test("以暱稱查出編號後列出棋譜", async () => {
  const fetch = reply(
    { result: 0, uid: "12" },
    {
      result: 0,
      chesslist: [
        {
          chessid: "99",
          blacknick: "甲",
          whitenick: "乙",
          starttime: "2026-12-08 21:56:08",
          movenum: 188,
          winner: 2,
        },
      ],
    },
  );
  expect(await listGames(fetch, " 棋手 & 1 ")).toEqual([
    {
      id: "99",
      black: "甲",
      white: "乙",
      time: "2026-12-08 21:56:08",
      title: "",
      moves: 188,
      winner: "W",
    },
  ]);
  expect(fetch.mock.calls[0][0]).toContain(
    "username=" + encodeURIComponent("棋手 & 1"),
  );
  expect(fetch.mock.calls[1][0]).toContain("dstuid=12&");
});

test("查無暱稱、空白輸入與非數字編號", async () => {
  await expect(
    listGames(reply({ result: 101201, uid: "0" }), "x"),
  ).rejects.toThrow("找不到");
  const fetch = reply();
  await expect(listGames(fetch, "  ")).rejects.toThrow("暱稱");
  await expect(fetchGame(fetch, "1&chessid=2")).rejects.toThrow("編號");
  expect(fetch).not.toHaveBeenCalled();
});

test("取得 SGF，連線與格式錯誤回報可讀訊息", async () => {
  expect(await fetchGame(reply({ result: 0, chess: "(;SZ[19])" }), "1")).toBe(
    "(;SZ[19])",
  );
  // 字面上的換行還原，跳脫的反斜線保留
  const chess = String.raw`(;SZ[19]\r\nC[甲\n乙\\n])`;
  expect(await fetchGame(reply({ result: 0, chess }), "1")).toBe(
    "(;SZ[19]\nC[甲\n乙" + String.raw`\\n])`,
  );
  await expect(fetchGame(reply({ result: 1 }), "1")).rejects.toThrow(
    "無法取得",
  );
  await expect(
    fetchGame(vi.fn().mockRejectedValue(Error("ENOTFOUND")), "1"),
  ).rejects.toThrow("無法連線");
  await expect(
    fetchGame(vi.fn().mockResolvedValue(new Response("<html>")), "1"),
  ).rejects.toThrow("格式");
});
