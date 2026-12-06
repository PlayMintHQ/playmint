import { useId } from 'react';
import { families } from '../game/visualQuality/families';

export default function ArtFamilySelect({ value, onChange, disabled = false, nativePreview = false, hybridPreview = false }) {
  const id = useId();
  return (
    <fieldset className="pm-beta-art-style" data-testid="art-family-select" disabled={disabled}>
      <legend>Art style</legend>
      <label className="pm-srOnly" htmlFor={id}>Art style</label>
      <select id={id} className="pm-input" value={value || 'auto'} onChange={event => onChange(event.target.value)}>
        <option value="auto">Auto · use prompt</option>
        {Object.entries(families).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <small>Choose the art style for a written prompt or a world below. Premium worlds require a matching premium pack; original artwork is never silently labeled premium.</small>
      {import.meta.env.PLAYMINT_FIXTURE_PREVIEW && !hybridPreview && <small>{nativePreview ? 'Offline library preview: only the listed Retro worlds are playable. Illustrated and Cinematic need a qualified pack or an authorized AI generation environment.' : 'Test preview: new AI artwork is disabled.'}</small>}
    </fieldset>
  );
}
