export type Props = Record<string, string[]>;
export interface RecordNode {
  props: Props;
  children: RecordNode[];
}

export function parse(text: string) {
  let i = 0,
    count = 0;
  function peek() {
    while (/\s/.test(text[i] ?? "")) i++;
    return text[i];
  }
  function requireChar(c: string) {
    if (peek() !== c)
      throw Error("SGF 格式錯誤，第 " + (i + 1) + " 字元應為 " + c);
    i++;
  }
  function value() {
    requireChar("[");
    let out = "";
    while (i < text.length) {
      let c = text[i++];
      if (c === "]") return out;
      if (c === "\\") {
        c = text[i++];
        if (c === "\n" || c === "\r") {
          if (text[i] === (c === "\n" ? "\r" : "\n")) i++;
          continue;
        }
      }
      out += c;
    }
    throw Error("SGF 屬性缺少結尾 ]");
  }
  function node(): RecordNode {
    requireChar(";");
    if (++count > 10000) throw Error("棋譜超過 10,000 個節點");
    const props: Props = {};
    while (/[A-Z]/.test(peek() ?? "")) {
      let key = "";
      while (/[A-Z]/.test(text[i] ?? "")) key += text[i++];
      const values = (props[key] ??= []);
      do {
        values.push(value());
      } while (peek() === "[");
    }
    return { props, children: [] };
  }
  function branch(depth: number): RecordNode {
    // 野狐的解說棋譜每個有變化的手都多一層，常超過 256
    if (depth > 1000) throw Error("棋譜分支過深");
    requireChar("(");
    const root = node();
    let tail = root;
    while (peek() === ";") {
      const next = node();
      tail.children.push(next);
      tail = next;
    }
    while (peek() === "(") tail.children.push(branch(depth + 1));
    requireChar(")");
    return root;
  }
  const tree = branch(0);
  if (peek()) throw Error("請開啟只含一局的 SGF 檔案");
  return tree;
}
export function serialize(root: RecordNode): string {
  let out = "(";
  for (let n = root; ; n = n.children[0]) {
    out += ";";
    for (const [key, values] of Object.entries(n.props)) {
      out +=
        key +
        values.map((s) => "[" + s.replace(/[\\\]]/g, "\\$&") + "]").join("");
    }
    if (n.children.length !== 1)
      return out + n.children.map(serialize).join("") + ")";
  }
}
