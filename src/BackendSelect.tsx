import { useMatch, type Backend } from "./store";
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
        <option value="gpu">GPU · OpenCL</option>
        <option value="cpu">CPU</option>
      </select>
    </label>
  );
}
