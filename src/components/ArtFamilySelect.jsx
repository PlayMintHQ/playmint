import { useId } from 'react';
import { families } from '../game/visualQuality/families';

export default function ArtFamilySelect({ value, onChange, disabled = false }) {
  const id = useId();
  return (
    <fieldset className="pm-beta-art-style" data-testid="art-family-select" disabled={disabled}>
      <legend>Art style</legend>
      <label className="pm-srOnly" htmlFor={id}>Art style</label>
      <select id={id} className="pm-input" value={value || 'auto'} onChange={event => onChange(event.target.value)}>
        <option value="auto">Auto · use prompt</option>
        {Object.entries(families).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <small>Choose the artistic direction for your written game prompt. Quick Start uses its own preset artwork.</small>
      {import.meta.env.PLAYMINT_FIXTURE_PREVIEW && !import.meta.env.PLAYMINT_STAGING_AI_PREVIEW && <small>Test preview: new AI artwork is disabled, so the selected style may still display built-in artwork.</small>}
      {import.meta.env.PLAYMINT_STAGING_AI_PREVIEW && <small>Staging campaign: real AI artwork requires the approved test account and remaining budget. Assets stay local for now.</small>}
    </fieldset>
  );
}
