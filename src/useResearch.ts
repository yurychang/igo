import { metadata, studyEntry } from "./records";
import { useMatch } from "./store";
import { useState, useEffect, useReducer, useMemo } from "react";
import { fromMatch, Study } from "./study";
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
type Workspace = { study: Study; source?: Game; file?: FileRef; saved: string };
export function useResearch(
  live: Game,
  komi: number,
  notify: (msg: string) => void,
  ai?: 1 | 2,
) {
  const { config, date } = useMatch();
  const liveStudy = () => fromMatch(live, komi, ai, metadata(config, date));
  const [doc, setDoc] = useState<Workspace>();
  const [active, setActive] = useState(false);
  const [revision, refresh] = useReducer((n) => n + 1, 0);
  const [tool, choose] = useState("move");
  const [label, setLabel] = useState("A");
  const [busy, setBusy] = useState(false);
  const study = active ? doc?.study : undefined;
  const dirty = useMemo(
    () => !!doc && doc.study.save() !== doc.saved,
    [doc, revision],
  );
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
  function replace(next: Workspace) {
    if (dirty && !window.confirm("目前研究尚未儲存，確定放棄變更？"))
      return false;
    setDoc(next);
    setActive(true);
    choose("move");
    return true;
  }
  function loadStudy(next: Study) {
    return replace({ study: next, saved: next.save() });
  }
  function branch(p: number | "pass") {
    edit(() => {
      if (study) {
        study.move(p);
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
        doc.study.move(p);
        choose("move");
        setActive(true);
        return;
      }
      const s = liveStudy();
      const saved = s.save();
      s.move(p);
      replace({ study: s, source: live, saved });
    });
  }
  function enter() {
    if (doc?.source === live) {
      setActive(true);
      return;
    }
    const s = liveStudy();
    replace({ study: s, source: live, saved: s.save() });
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
      if (replace({ study: s, file, saved: s.save() }))
        await window.archive.save(studyEntry(s, crypto.randomUUID()));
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
        await window.archive.save(studyEntry(study, crypto.randomUUID()));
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
      if (e.key === "ArrowRight")
        edit(
          () => (study.current = study.current.children[0] ?? study.current),
        );
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return {
    study,
    dirty,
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
