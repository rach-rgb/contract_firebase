// Plays a scene's recording segments back to back at clip size (1920×1080). A `hold` segment freezes
// one clip frame. The parent scales this into the card.
import React from "react";
import { Freeze, OffthreadVideo, Sequence, staticFile } from "remotion";
import { type Seg, segLength } from "../timeline";

const VIDEO_STYLE: React.CSSProperties = { width: 1920, height: 1080, display: "block" };

const clipSrc = (id: string) => staticFile(`clips/${id}.mp4`);

export const Recording: React.FC<{ segs: Seg[] }> = ({ segs }) => {
  let at = 0;
  return (
    <>
      {segs.map((s, i) => {
        const from = at;
        const len = segLength(s);
        at += len;
        return (
          <Sequence key={i} from={from} durationInFrames={len} layout="none">
            {"hold" in s ? (
              <Freeze frame={s.at}>
                <OffthreadVideo src={clipSrc(s.clip)} muted style={VIDEO_STYLE} />
              </Freeze>
            ) : (
              <OffthreadVideo src={clipSrc(s.clip)} muted startFrom={s.from} style={VIDEO_STYLE} />
            )}
          </Sequence>
        );
      })}
    </>
  );
};
