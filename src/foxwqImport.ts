import { parse, serialize } from "./sgf";

// 只留實戰主線。解說分支與註解不保存，分支裡也有棋盤外座標 (如 B[ot])
export function mainLineOnly(sgf: string) {
  const root = parse(sgf);
  for (let node = root; node; node = node.children[0]) {
    delete node.props.C;
    node.children.splice(1);
  }
  return serialize(root);
}

// 以野狐棋譜編號識別，重複匯入不覆蓋已在棋譜庫做過的研究
export const recordId = (chessid: string) => "foxwq-" + chessid;

export type Range = { days: string; from: string; to: string };

// days: "" 全部、"custom" 自訂起訖，其餘為含今天在內的天數
export function inRange(time: string, range: Range, today: string) {
  const date = time.slice(0, 10);
  if (range.days === "custom")
    return (
      (!range.from || date >= range.from) && (!range.to || date <= range.to)
    );
  if (!range.days) return true;
  const start = new Date(today + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - Number(range.days) + 1);
  return date >= start.toISOString().slice(0, 10);
}
