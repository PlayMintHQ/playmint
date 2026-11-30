import { useId } from 'react';
import { DIFFICULTY_CONTROL, HAZARD_COUNT_CONTROL, MODE_CONTROLS, MOVEMENT_CONTROLS } from '../game/gameplaySettings';
import { healthPreset, MAX_LEVELS } from '../game/progression';

export function SettingSlider({ name, label, value, help, onChange, automatic, onToggleAutomatic, ...range }) {
  const id = useId();
  return (
    <div className="pm-beta-slider-field">
      <div className="pm-beta-slider-label">
        <label htmlFor={id}>{label}</label>
        <div className="pm-beta-slider-value">
          <output htmlFor={id}>{automatic ? 'Auto' : Math.round(value)}</output>
          {onToggleAutomatic && (
            <button type="button" className="pm-beta-auto" onClick={onToggleAutomatic}
              aria-label={automatic ? `Set ${label} to ${value}` : `Use automatic ${label}`}>
              {automatic ? `Set ${value}` : 'Use auto'}
            </button>
          )}
        </div>
      </div>
      {help && <p id={`${id}-help`} className="pm-beta-setting-help">{help}</p>}
      <input type="range" className="pm-slider" id={id} name={name} value={value} onChange={onChange}
        aria-describedby={help ? `${id}-help` : undefined} {...range} />
    </div>
  );
}

export function ModeSliders({ controls, liveParams, onSliderChange, onSetValue }) {
  return controls?.map(({ fallback, ...control }) => {
    const current = liveParams[control.name];
    const automatic = !!onSetValue && current === undefined;
    return <SettingSlider key={control.name} {...control} value={current ?? fallback} onChange={onSliderChange}
      automatic={automatic} onToggleAutomatic={onSetValue && (() => onSetValue(control.name, automatic ? fallback : undefined))} />;
  });
}

export function ArenaRuleControls({ rules, onSliderChange, onSetValue }) {
  const id = useId();
  const hasAutomatic = !!onSetValue;
  return (
    <>
      <div>
        <label className="pm-label" htmlFor={`${id}-edge`}>Arena edge</label>
        <select id={`${id}-edge`} name="shooterEdge" value={rules.edge ?? ''} onChange={onSliderChange}>
          {hasAutomatic && <option value="">Automatic</option>}
          <option value="wall">Solid walls</option>
          <option value="void">Deadly drop (rooftop / cliff)</option>
          <option value="water">Deep water (island)</option>
        </select>
      </div>
      <div>
        <label className="pm-label" htmlFor={`${id}-hazard`}>Hazard pools</label>
        <p id={`${id}-hazard-help`} className="pm-beta-setting-help">Hazards occupy parts of the arena. Shallow water slows movement, burns deal damage, and pits cause falls.</p>
        <select id={`${id}-hazard`} aria-describedby={`${id}-hazard-help`} name="shooterHazard" value={rules.hazard ?? ''} onChange={onSliderChange}>
          {hasAutomatic && <option value="">Automatic</option>}
          <option value="none">None</option>
          <option value="lava">Lava (burns)</option>
          <option value="fire">Fire (burns)</option>
          <option value="acid">Acid (burns)</option>
          <option value="water">Shallow water (slows)</option>
          <option value="pit">Pits (fall)</option>
        </select>
      </div>
      {rules.hazard !== 'none' && <ModeSliders controls={[HAZARD_COUNT_CONTROL]}
        liveParams={{ shooterHazardCount: rules.count }} onSliderChange={onSliderChange} onSetValue={onSetValue} />}
    </>
  );
}

export function SettingsGroup({ title, collapsible = false, children }) {
  if (collapsible) {
    return (
      <details className="pm-beta-settings-group">
        <summary>{title}</summary>
        <div className="pm-beta-settings-fields">{children}</div>
      </details>
    );
  }
  return (
    <section className="pm-beta-settings-group">
      <h3>{title}</h3>
      <div className="pm-beta-settings-fields">{children}</div>
    </section>
  );
}

export function CreateGameSettings({ gameType, overrides, onSetValue, onReset }) {
  const projectilesId = useId();
  const progressionId = useId();
  const isRunner = gameType === 'runner';
  const finite = !isRunner || overrides.runnerFormat === 'finite';
  const health = healthPreset(overrides.difficulty);
  const handleChange = ({ target }) => {
    const { name, value } = target;
    onSetValue(name, value === '' ? undefined : target.type === 'range' ? Number(value) : value);
  };
  const sliderProps = { liveParams: overrides, onSliderChange: handleChange, onSetValue };
  return (
    <SettingsGroup title="Game Settings" collapsible>
      {gameType ? (
        <>
          <p className="pm-beta-setting-help">Applies to Quick Start and prompt generation. Auto uses the world or prompt defaults. Manual settings take priority over difficulty presets.</p>
          <ModeSliders controls={[DIFFICULTY_CONTROL]} {...sliderProps} />
          {!isRunner && <p className="pm-beta-setting-help">{health.label} starts with {health.hearts} {health.hearts === 1 ? 'heart' : 'hearts'}. Auto uses Normal.</p>}
          {isRunner && <div>
            <label className="pm-label" htmlFor={`${progressionId}-format`}>Runner format</label>
            <select id={`${progressionId}-format`} value={overrides.runnerFormat ?? 'endless'}
              onChange={({ target }) => onSetValue('runnerFormat', target.value)}>
              <option value="endless">Endless</option>
              <option value="finite">Finite</option>
            </select>
          </div>}
          {finite && <div>
            <label className="pm-label" htmlFor={`${progressionId}-levels`}>{gameType === 'shooter' ? 'Arena stages' : 'Levels'}</label>
            <select id={`${progressionId}-levels`} value={overrides.levelCount ?? MAX_LEVELS}
              onChange={({ target }) => onSetValue('levelCount', Number(target.value))}>
              {[1, 2, 3].map((count) => <option key={count} value={count}>{count}</option>)}
            </select>
            {gameType === 'shooter' && <p className="pm-beta-setting-help">Stages split the existing wave count. Each stage needs at least one wave.</p>}
            {!isRunner && <p className="pm-beta-setting-help">The final {gameType === 'shooter' ? 'stage' : 'level'} ends with a boss encounter.</p>}
          </div>}
          <SettingsGroup title="Physics & movement" collapsible>
            <ModeSliders controls={MOVEMENT_CONTROLS[gameType]} {...sliderProps} />
          </SettingsGroup>
          <SettingsGroup title="Mode-specific settings" collapsible>
            <ModeSliders controls={MODE_CONTROLS[gameType]} {...sliderProps} />
            {gameType === 'platformer' && (
              <div>
                <label className="pm-label" htmlFor={projectilesId}>Projectiles</label>
                <select id={projectilesId} value={overrides.actionProjectileEnabled === undefined ? '' : String(overrides.actionProjectileEnabled)}
                  onChange={({ target }) => onSetValue('actionProjectileEnabled', target.value === '' ? undefined : target.value === 'true')}>
                  <option value="">Automatic</option>
                  <option value="true">Enabled</option>
                  <option value="false">Disabled</option>
                </select>
              </div>
            )}
            {gameType === 'shooter' && <ArenaRuleControls onSliderChange={handleChange} onSetValue={onSetValue} rules={{
              edge: overrides.shooterEdge, hazard: overrides.shooterHazard, count: overrides.shooterHazardCount,
            }} />}
          </SettingsGroup>
          <button type="button" className="pm-btn pm-btn-muted" onClick={onReset}>Reset to Defaults</button>
        </>
      ) : (
        <p className="pm-beta-setting-help">Select Runner, Action Quest, or Shooter Arena above to configure its settings.</p>
      )}
    </SettingsGroup>
  );
}
