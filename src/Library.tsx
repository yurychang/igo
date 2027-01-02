import { useEffect, useState } from "react";
import { useMatch } from "./store";
import type { Listing, Source } from "../archive";
import { Study } from "./study";
import type { Research } from "./useResearch";
import { studyEntry } from "./records";
import { rankName, readHistory, type Segment } from "./aiHistory";
import { Winner } from "./Winner";

const sourceNames: Record<Source, string> = {
  match: "本機對弈",
  foxwq: "野狐",
  sgf: "SGF 與研究",
};

export function Library({ r, close }: { r: Research; close: () => void }) {
  const [rows, list] = useState<Listing[]>([]);
  const [name, search] = useState(""),
    [date, setDate] = useState(""),
    [result, filter] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [expanded, expand] = useState<string>();
  const [msg, report] = useState("");
  const [version, update] = useState(0);
  useEffect(() => {
    let active = true;
    window.archive
      .list(name, date, result, sources)
      .then((data) => {
        if (active) list(data);
      })
      .catch((e) => report(e.message));
    return () => {
      active = false;
    };
  }, [name, date, result, sources, version]);
  async function load(id: string, live = false) {
    try {
      const row = await window.archive.get(id);
      if (live) {
        r.leave();
        useMatch.getState().load(row);
      } else {
        const study = new Study(row.sgf);
        if (row.ai && !study.root.props.IGOAI && readHistory(row.ai).length)
          study.root.props.IGOAI = [row.ai];
        study.jump(Infinity);
        // 實戰紀錄另存研究副本，避免試下覆蓋實戰
        if (!r.loadStudy(study, row.snapshot ? undefined : row.id)) return;
      }
      close();
    } catch (e) {
      report((e as Error).message);
    }
  }
  return (
    <section className="library">
      <div className="filters">
        <input
          aria-label="搜尋棋手"
          placeholder="搜尋棋手"
          value={name}
          onChange={(e) => search(e.target.value)}
        />
        <input
          aria-label="對局日期"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <select
          aria-label="勝負"
          value={result}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">全部結果</option>
          <option value="B">黑勝</option>
          <option value="W">白勝</option>
          <option value="0">和棋</option>
          <option value="V">無勝負</option>
          <option value="live">可續弈</option>
        </select>
      </div>
      <div className="sources" role="group" aria-label="棋譜來源">
        <span>來源</span>
        {(Object.keys(sourceNames) as Source[]).map((key) => (
          <button
            key={key}
            aria-pressed={sources.includes(key)}
            onClick={() =>
              setSources(
                sources.includes(key)
                  ? sources.filter((other) => other !== key)
                  : [...sources, key],
              )
            }
          >
            {sourceNames[key]}
          </button>
        ))}
      </div>
      {r.study && (
        <button
          onClick={async () => {
            try {
              await window.archive.save(
                studyEntry(r.study!, crypto.randomUUID()),
              );
              update(version + 1);
              report("已加入研究副本");
            } catch (e) {
              report((e as Error).message);
            }
          }}
        >
          加入目前研究副本
        </button>
      )}
      {msg && <p>{msg}</p>}
      {!rows.length && <p>沒有符合的棋譜。對弈落子或開啟 SGF 後會自動加入。</p>}
      {rows.map((row) => {
        const history = readHistory(row.ai);
        const open = history.length > 0 && expanded === row.id;
        const ranks = history
          .map((h) => rankName(h.settings.rank))
          .filter((r, i, a) => !i || a[i - 1] !== r);
        const label = ranks.length > 2 ? [ranks[0], "…", ranks.at(-1)] : ranks;
        function badge(color: 1 | 2, name: string) {
          if (!history.length)
            return name === "KataGo" && <small>未記錄</small>;
          if (history[0].settings.color !== color) return null;
          return (
            // 點擊會冒泡到整張卡片，保留按鈕讓鍵盤可展開
            <button className="aiBadge" aria-expanded={open}>
              {label.join(" → ")}
            </button>
          );
        }
        return (
          <div
            className={"entry" + (history.length ? " expandable" : "")}
            key={row.id}
            onClick={(e) => {
              const button = (e.target as Element).closest("button");
              if (history.length && (!button || button.matches(".aiBadge")))
                expand(open ? undefined : row.id);
            }}
          >
            <div>
              <strong>
                <span>{row.black}</span>
                {badge(1, row.black)}
                <Winner won={row.result.startsWith("B")} />
                <small>vs</small>
                <span>{row.white}</span>
                {badge(2, row.white)}
                <Winner won={row.result.startsWith("W")} />
              </strong>
              <p>
                {row.date} · {row.moves} 手 ·{" "}
                {row.result || (row.live ? "未完成" : "研究")}
              </p>
            </div>
            {row.live === 1 && (
              <button className="primary" onClick={() => load(row.id, true)}>
                續弈
              </button>
            )}
            <button onClick={() => load(row.id)}>開啟研究</button>
            {open && (
              <section className="aiDetails">
                {history.map((segment) => (
                  <SettingsDetails
                    key={segment.from}
                    segment={segment}
                    multiple={history.length > 1}
                  />
                ))}
              </section>
            )}
          </div>
        );
      })}
    </section>
  );
}

function SettingsDetails({
  segment,
  multiple,
}: {
  segment: Segment;
  multiple: boolean;
}) {
  const { from, settings: s, runtime } = segment;
  const backend = { auto: "自動", cpu: "CPU", gpu: "GPU", custom: "自訂" }[
    s.backend
  ];
  return (
    <section>
      <b>
        {s.color === 1 ? "黑" : "白"}棋 AI 設定
        {multiple && " · 第 " + from + " 手起"}
      </b>
      <dl>
        <div>
          <dt>棋力設定</dt>
          <dd>
            {rankName(s.rank)}
            {s.rank && "（估計）"}
          </dd>
        </div>
        <div>
          <dt>每手上限</dt>
          <dd>{s.seconds} 秒</dd>
        </div>
        <div>
          <dt>搜尋上限</dt>
          <dd>{s.visits} 次</dd>
        </div>
        <div>
          <dt>執行緒</dt>
          <dd>{s.threads}</dd>
        </div>
        <div>
          <dt>運算方式</dt>
          <dd>{backend}</dd>
        </div>
        <div>
          <dt>實際運算</dt>
          <dd>
            {runtime?.backend === "OpenCL" || runtime?.backend === "Metal"
              ? `GPU（${runtime.backend}）`
              : runtime?.backend || "未記錄"}
          </dd>
        </div>
        <div>
          <dt>引擎版本</dt>
          <dd>{runtime?.version || "未記錄"}</dd>
        </div>
        <div>
          <dt>使用模型</dt>
          <dd>{runtime?.model || "未記錄"}</dd>
        </div>
      </dl>
    </section>
  );
}
