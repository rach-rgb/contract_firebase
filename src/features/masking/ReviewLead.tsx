import { Callout } from "@/components/Callout";

interface Props {
  total: number;
  typeCount: number;
  kb: string;
}

/** Heading, summary sentence and the "nothing masked" warning of the review screen. */
export function ReviewLead({ total, typeCount, kb }: Props) {
  return (
    <>
      <h1>Check what the cloud will receive</h1>
      <p className="lead">
        {total === 0 ? (
          "We found nothing to mask in this file."
        ) : (
          <>
            <strong>
              {total} {total === 1 ? "item" : "items"}
            </strong>{" "}
            across {typeCount} {typeCount === 1 ? "type was" : "types were"} replaced.
            <br />
            Only the masked version, about {kb} KB, is sent.
            <br />
            Use the marker to hide more or the eraser to show a value again.
          </>
        )}
      </p>
      {total === 0 && (
        <Callout kind="warn" title="Nothing was masked">
          If this contract names people, companies, amounts or accounts, masking may have missed
          them. Select them with the marker, or cancel and check the file before you send.
        </Callout>
      )}
    </>
  );
}
