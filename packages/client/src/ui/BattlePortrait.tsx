import { useState } from "react";
import { battleUnitImage } from "../battle/battleAssets.ts";

/** Рисунок по точному ID или первая буква, если файла нет либо он повреждён. */
export function BattlePortrait({ id, name }: { readonly id: string; readonly name: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const image = battleUnitImage(id);
  return (
    <span className="battle-portrait" aria-hidden="true">
      {!loaded && name.slice(0, 1)}
      {image !== undefined && !failed && (
        <img
          src={image}
          alt=""
          onLoad={() => {
            setLoaded(true);
          }}
          onError={() => {
            setFailed(true);
            setLoaded(false);
          }}
        />
      )}
    </span>
  );
}
