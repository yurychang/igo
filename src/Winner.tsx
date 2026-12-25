import { Trophy } from "lucide-react";

export function Winner({ won }: { won: boolean }) {
  return won ? (
    <Trophy className="trophy" role="img" aria-label="勝方" />
  ) : null;
}
