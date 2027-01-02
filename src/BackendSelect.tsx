import { useMatch, type Backend } from "./store";
import { gpuName } from "./platform";
export function BackendSelect({ disabled = false }: { disabled?: boolean }) {
  const { backend, setBackend } = useMatch();
  return (
    <label>
      全域運算引擎
      <select
        disabled={disabled}
        value={backend}
        onChange={(e) => setBackend(e.target.value as Backend)}
      >
        <option value="auto">自動 · 優先 GPU</option>
        <option value="gpu">GPU · {gpuName}</option>
        <option value="cpu">CPU</option>
      </select>
    </label>
  );
}
