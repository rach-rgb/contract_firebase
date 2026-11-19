import { Callout } from "@/components/Callout";
import { HIDE_TOOLS } from "@/core/uiText";

interface Props {
  total: number;
  typeCount: number;
}

/** Heading, summary sentence and the "nothing hidden" warning of the review screen. */
export function ReviewLead({ total, typeCount }: Props) {
  return (
    <>
      <h1>Check what was hidden</h1>
      <p className="lead">
        {total === 0 ? (
          "We found nothing to hide in this file."
        ) : (
          <>
            <strong>
              {total} {total === 1 ? "item" : "items"}
            </strong>{" "}
            across {typeCount} {typeCount === 1 ? "type was" : "types were"} hidden.
            <br />
            Use {HIDE_TOOLS.hide} to hide more or {HIDE_TOOLS.show} to bring a value back.
          </>
        )}
      </p>
      {total === 0 && (
        <Callout kind="warn" title="Nothing was hidden">
          If this contract names people, companies, amounts or accounts, they may have been missed.
          Select them with {HIDE_TOOLS.hide}, or cancel and check the file before you send.
        </Callout>
      )}
    </>
  );
}
