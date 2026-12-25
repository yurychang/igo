import { useState, useEffect } from "react";
import type { UpdateState } from "../updates";
import { saveCheckpoint } from "./store";
type Info = UpdateState & {
  current: string;
  auto: boolean;
  installed: boolean;
  supported: boolean;
};
declare global {
  interface Window {
    updates: {
      get(): Promise<Info>;
      enable(on: boolean): Promise<void>;
      check(): void;
      cancel(): void;
      install(): Promise<void>;
      subscribe(cb: (s: Info) => void): () => void;
    };
  }
}
export function useUpdates() {
  const [info, set] = useState<Info>();
  useEffect(() => {
    let current = true;
    const off = window.updates.subscribe((s) => {
      current = false;
      set(s);
    });
    window.updates.get().then((s) => {
      if (current) set(s);
    });
    return () => {
      current = false;
      off();
    };
  }, []);
  return info;
}
export function SoftwareUpdate({
  info,
  blocked,
  lock,
}: {
  info: Info;
  lock: (value: boolean) => void;
  blocked: boolean;
}) {
  const [error, warn] = useState("");
  const [waiting, wait] = useState(false);
  const s = info;
  const busy = s.phase === "checking" || s.phase === "downloading";
  const locked = waiting || s.phase === "verifying";
  const text = {
    idle: "私人 GitHub Releases · yurychang/igo",
    checking: "正在檢查更新…",
    current: "已是最新版本",
    empty: "目前尚無正式版本",
    error: s.message,
    downloading: "正在下載 v" + s.version + " · " + s.percent + "%",
    ready: "v" + s.version + " 已驗證，準備安裝",
    verifying: "正在再次核對安裝檔…",
  }[s.phase];
  async function install() {
    wait(true);
    warn("");
    lock(true);
    try {
      await saveCheckpoint();
      await window.updates.install();
    } catch {
      warn("儲存或安裝失敗，請確認棋譜已保存並重試。");
    } finally {
      lock(false);
      wait(false);
    }
  }
  return (
    <section className="software-update" aria-label="軟體更新">
      <div>
        <strong>iGo v{s.current}</strong>
        {busy ? (
          <button onClick={() => window.updates.cancel()}>取消</button>
        ) : s.phase === "ready" ? (
          <button
            className="primary"
            disabled={locked || blocked}
            onClick={install}
          >
            {s.installed ? "更新並重啟" : "開啟安裝程式"}
          </button>
        ) : (
          <button
            disabled={!s.supported || locked}
            onClick={() => {
              warn("");
              window.updates.check();
            }}
          >
            檢查更新
          </button>
        )}
      </div>
      <label>
        自動檢查並下載更新
        <input
          type="checkbox"
          checked={s.auto}
          disabled={!s.supported || locked}
          onChange={(e) => {
            warn("");
            window.updates
              .enable(e.target.checked)
              .catch(() => warn("無法儲存更新偏好"));
          }}
        />
      </label>
      {s.phase === "downloading" && <progress max={100} value={s.percent} />}
      <p role="status">
        {!s.supported ? "目前僅支援 Windows x64 更新" : error || text}
      </p>
      {blocked && s.phase === "ready" && (
        <p>請先儲存研究棋譜，並完成計分或正在進行的操作。</p>
      )}
    </section>
  );
}
