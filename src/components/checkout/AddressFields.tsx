import { INDIAN_STATES, type AddressInput } from '@shared/schemas';

export type AddressDraft = Required<Omit<AddressInput, 'country'>> & { country: 'IN' };

export const emptyAddress = (): AddressDraft => ({ name: '', phone: '', line1: '', line2: '', landmark: '', city: '', state: '' as AddressDraft['state'], pin: '', country: 'IN' });

interface Props {
  prefix: string;
  value: AddressDraft;
  errors: Record<string, string>;
  onChange: (v: AddressDraft) => void;
  onPinBlur?: () => void;
}

export default function AddressFields({ prefix, value, errors, onChange, onPinBlur }: Props) {
  const field = (key: keyof AddressDraft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, span = 'sm:col-span-2') => (
    <div className={span}>
      <label htmlFor={`${prefix}-${key}`} className="field-label">{label}</label>
      <input
        id={`${prefix}-${key}`}
        className="input"
        value={String(value[key] ?? '')}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `${prefix}-${key}-err` : undefined}
        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
        {...props}
      />
      {errors[key] && <p id={`${prefix}-${key}-err`} className="field-error">{errors[key]}</p>}
    </div>
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {field('name', 'Full name', { autoComplete: `section-${prefix} name`, required: true })}
      {field('phone', 'Mobile number', { autoComplete: `section-${prefix} tel-national`, inputMode: 'tel', required: true, maxLength: 14 }, '')}
      {field('pin', 'PIN code', { autoComplete: `section-${prefix} postal-code`, inputMode: 'numeric', maxLength: 6, required: true, onBlur: onPinBlur }, '')}
      {field('line1', 'House / flat, building, street', { autoComplete: `section-${prefix} address-line1`, required: true })}
      {field('line2', 'Area / locality (optional)', { autoComplete: `section-${prefix} address-line2` })}
      {field('landmark', 'Landmark (optional)', {}, '')}
      {field('city', 'City', { autoComplete: `section-${prefix} address-level2`, required: true }, '')}
      <div className="sm:col-span-2">
        <label htmlFor={`${prefix}-state`} className="field-label">State</label>
        <select id={`${prefix}-state`} className="input" value={value.state} aria-invalid={!!errors.state} autoComplete={`section-${prefix} address-level1`} onChange={(e) => onChange({ ...value, state: e.target.value as AddressDraft['state'] })}>
          <option value="">Choose a state</option>
          {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        {errors.state && <p className="field-error">{errors.state}</p>}
      </div>
    </div>
  );
}
