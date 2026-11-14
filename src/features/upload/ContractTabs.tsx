import { contractTypes } from "@/infra/config";

interface Props {
  value: string;
  onChange: (id: string) => void;
}

/** Folder tabs. Types without a checklist yet are shown but cannot be picked. */
export function ContractTabs({ value, onChange }: Props) {
  return (
    <div className="ctabs" role="radiogroup" aria-label="Contract type">
      {contractTypes.types.map((t) => (
        <div className="ctab" key={t.id}>
          <input
            type="radio"
            name="contract-type"
            id={`ct-${t.id}`}
            value={t.id}
            checked={t.id === value}
            disabled={!t.enabled}
            onChange={() => onChange(t.id)}
          />
          <label htmlFor={`ct-${t.id}`} title={t.enabled ? t.description : "Coming soon"}>
            {t.label}
            {!t.enabled && <span> (soon)</span>}
          </label>
        </div>
      ))}
    </div>
  );
}
