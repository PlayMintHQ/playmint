import React from 'react';
import { families } from '../game/visualQuality/families';

export default function ArtFamilySelect({ value, onChange }) {
  return <label>Art style
    <select className="pm-input" value={value || 'auto'} onChange={event => onChange(event.target.value)}>
      <option value="auto">Auto · use prompt</option>
      {Object.entries(families).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
  </label>;
}
