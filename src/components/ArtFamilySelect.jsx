import { useId } from 'react';
import { families } from '../game/visualQuality/families';

export default function ArtFamilySelect({ value, onChange, disabled = false, nativePreview = false, hybridPreview = false, inGame = false }) {
  const id = useId();
  return (
    <fieldset className="pm-beta-art-style" data-testid="art-family-select" disabled={disabled}>
      <legend>Art style</legend>
      <label className="pm-srOnly" htmlFor={id}>Art style</label>
      <select id={id} className="pm-input" value={value || 'auto'} onChange={event => onChange(event.target.value)}>
        {!inGame && <option value="auto">Auto · use prompt</option>}
        {Object.entries(families).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <small>{inGame ? 'Change the artwork of this game, using the original prompt. The mode and gameplay settings are kept. If matching artwork is unavailable, the current game is kept.' : 'Choose the art style for a written prompt or a world below. Premium worlds require a matching premium pack; original artwork is never silently labeled premium.'}</small>
      {!inGame && import.meta.env.PLAYMINT_FIXTURE_PREVIEW && !hybridPreview && <small>{nativePreview ? 'Library-only preview: Retro, Illustrated and Cinematic candidates are available for the listed themes. No AI artwork. Artistic approval is pending.' : 'Test preview: new AI artwork is disabled.'}</small>}
    </fieldset>
  );
}
