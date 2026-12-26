import { metadata, studyEntry } from "./records";
import { useMatch } from "./store";
import { useState, useEffect, useReducer, useMemo } from "react";
import { fromMatch, sequenceNumbers, Study, type Position } from "./study";
import type { Game } from "./game";

type FileRef = { id: string; name: string };
declare global {
  interface Window {
    files: {
      open(): Promise<(FileRef & { text: string }) | undefined>;
      save(text: string, id?: string): Promise<FileRef | undefined>;
    };
  }
}
type Workspace = {
  study: Study;
  // 載入時的主線節點，用來分辨原棋譜與之後的試下
  original: Set<Study["current"]>;
  // 最近一次點選建議落點時自動擺上的手數順序 (1, 2, 3...)
  sequence?: Map<Position, number>;
  source?: Game;
  end?: Study["current"];
  file?: FileRef;
  // 棋譜庫中的識別碼與已寫入的內容
  id: string;
  synced: string;
  // 匯出檔案中的內容
  saved: string;
};
function mainLine(study: Study) {
  const nodes = new Set([study.root]);
  for (let p = study.root; p.children.length;) nodes.add((p = p.children[0]));
  return nodes;
}
export function finished(game: Game) {
  return !["對弈中", "待計分"].includes(game.status);
}
export function useResearch(
  live: Game,
  komi: number,
  notify: (msg: string) => void,
  ai?: 1 | 2,
) {
  const { config, date } = useMatch();
  const liveStudy = () => fromMatch(live, komi, ai, metadata(config, date, live));
  const [doc, setDoc] = useState<Workspace>();
  const [active, setActive] = useState(false);
  const [revision, refresh] = useReducer((n) => n + 1, 0);
  const [tool, choose] = useState("move");
  const [label, setLabel] = useState("A");
  const [busy, setBusy] = useState(false);
  const study = active ? doc?.study : undefined;
  const [failed, fail] = useState(false);
  const text = useMemo(() => doc?.study.save(), [doc, revision]);
  useEffect(() => {
    if (!doc || text === undefined || text === doc.synced) return;
    doc.synced = text;
    window.archive.save(studyEntry(doc.study, doc.id)).then(
      () => fail(false),
      (e) => {
        fail(true);
        window.dispatchEvent(
          new CustomEvent("save-error", { detail: e.message }),
        );
      },
    );
  }, [doc, text]);
  // 沒有匯出檔案的研究只靠棋譜庫保存，寫入成功即無待存內容
  const dirty = !!doc && text !== doc.saved && (!!doc.file || failed);
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [dirty]);
  useEffect(() => {
    document.title =
      (dirty ? "* " : "") +
      (study ? (doc?.file?.name ?? "本局研究") + " · " : "") +
      "iGo 圍棋";
  }, [dirty, study, doc]);
  function edit(action: () => void) {
    try {
      action();
      refresh();
    } catch (e) {
      notify((e as Error).message);
    }
  }
  function replace(
    next: Omit<Workspace, "id" | "synced" | "original">,
    id: string = crypto.randomUUID(),
    original = mainLine(next.study),
  ) {
    if (dirty && !window.confirm("目前研究尚未儲存，確定放棄變更？"))
      return false;
    fail(false);
    setDoc({ ...next, id, original, synced: next.saved });
    setActive(true);
    choose("move");
    return true;
  }
  function loadStudy(next: Study, id?: string) {
    return replace({ study: next, saved: next.save() }, id);
  }
  function branch(moves: (number | "pass") | (number | "pass")[]) {
    const line = Array.isArray(moves) ? moves : [moves];
    if (!line.length) return;
    const playLine = (target: Study) => {
      const sequence = new Map<Position, number>();
      let n = 0;
      for (const step of line) {
        try {
          target.move(step);
          sequence.set(target.current, ++n);
        } catch {
          break;
        }
      }
      return sequence;
    };
    edit(() => {
      if (study) {
        const sequence = playLine(study);
        if (sequence.size) doc!.sequence = sequence;
        choose("move");
        return;
      }
      if (doc?.source === live) {
        const steps: (number | "pass")[] = [];
        for (let g = live; g.previous; g = g.previous)
          if (g.moves !== g.previous.moves && g.last !== undefined)
            steps.push(g.last);
        doc.study.current = doc.study.root;
        for (const step of steps.reverse()) doc.study.move(step);
        const sequence = playLine(doc.study);
        if (sequence.size) doc.sequence = sequence;
        choose("move");
        setActive(true);
        return;
      }
      const s = liveStudy();
      const saved = s.save(),
        end = s.current;
      const original = mainLine(s);
      const sequence = playLine(s);
      replace(
        {
          study: s,
          source: live,
          end,
          saved,
          sequence: sequence.size ? sequence : undefined,
        },
        crypto.randomUUID(),
        original,
      );
    });
  }
  function enter() {
    if (doc?.source === live) {
      setActive(true);
      return;
    }
    const s = liveStudy();
    replace({ study: s, source: live, end: s.current, saved: s.save() });
  }
  async function fileAction(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      notify((e as Error).message.replace(/^.*?Error: /, ""));
    } finally {
      setBusy(false);
    }
  }
  const open = () =>
    fileAction(async () => {
      const result = await window.files.open();
      if (!result) return;
      const { text, ...file } = result;
      const s = new Study(text);
      s.jump(Infinity);
      const entry = studyEntry(s, crypto.randomUUID());
      // 重複匯入相同內容時沿用同一筆紀錄
      entry.id = (await window.archive.find(entry.sgf)) ?? entry.id;
      if (replace({ study: s, file, saved: entry.sgf }, entry.id))
        await window.archive.save(entry);
    });
  const save = (as = false) =>
    fileAction(async () => {
      const text = (study ?? liveStudy()).save();
      const file = await window.files.save(
        text,
        as || !study ? undefined : doc?.file?.id,
      );
      if (!file) return;
      if (study) {
        setDoc({ ...doc!, file, saved: text });
      }
      notify("已儲存 " + file.name);
    });
  function point(p: number) {
    if (!study) return;
    edit(() => {
      if (tool === "move") study.move(p);
      else if (["AB", "AW", "AE"].includes(tool)) study.setup(tool, p);
      else {
        if (tool === "LB" && !label.trim()) throw Error("請先輸入字母或數字");
        study.mark(p, tool, label.trim());
      }
    });
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector("dialog[open]") || busy) return;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === "o") {
          e.preventDefault();
          void open();
        }
        if (e.key.toLowerCase() === "s") {
          e.preventDefault();
          void save(e.shiftKey);
        }
        return;
      }
      if (!study || (e.target as HTMLElement).matches("textarea,input,select"))
        return;
      if (e.key === "ArrowLeft") edit(() => study.back());
      if (e.key === "ArrowRight") edit(() => study.forward());
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return {
    study,
    fileName: study ? (doc?.file?.name ?? "本局研究") : undefined,
    source: study ? doc!.source : undefined,
    // 原棋譜在目前局面之後的那一手
    next: study?.current.children.find(
      (child) => doc!.original.has(child) && (child.props.B || child.props.W),
    ),
    numbers: study ? sequenceNumbers(study.current, doc?.sequence) : undefined,
    dirty,
    ending:
      !!study &&
      doc!.source === live &&
      finished(live) &&
      study.current === doc!.end,
    tool,
    choose,
    label,
    setLabel,
    edit,
    point,
    open,
    save,
    busy,
    enter,
    loadStudy,
    branch,
    leave: () => setActive(false),
    resume: doc && doc.source !== live ? () => setActive(true) : undefined,
  };
}
export type Research = ReturnType<typeof useResearch>;
