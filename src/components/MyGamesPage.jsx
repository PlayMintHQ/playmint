// PLAY opens the game's own record: /g/<rowId>?play=1 (2026-11-05, client: "a
// Community game should load from its exact public game ID / public game
// record"). The public page fetches that row by id and boots it — one path for
// My Games, Community and shared links, always the row that was clicked.
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/authContext';
import ConfirmDialog from './ConfirmDialog';
import { IconPlay, IconGlobe, IconLock, IconShare, IconRemix, IconGamepad, IconSearch } from './Icons';
import { BetaHero, BetaLink } from './BetaShell';
import { navigate } from '../router';
import { listMyGames, listPublicGames, renameGame, deleteGame, setGameVisibility, setGameRemix } from '../game/savedGames';
import { FEATURED_GAME_IDS, REJECTED_THUMBNAILS } from '../game/savedGames/featuredGames';
import { inspectCommunityThumbnail } from '../game/savedGames/thumbnailQuality';
import { shareLink, copyLink, gameShareUrl } from '../utils/shareUtils';
import { THEME_ART_URLS } from '../game/themes';

// games.mode holds the internal gameType; the UI has always called the
// platformer "Action Quest" (ScreenZero's AVAILABLE_MODES is the source).
const MODE_LABELS = {
  runner: 'Runner',
  platformer: 'Action Quest',
  shooter: 'Shooter Arena',
};

const modeLabel = (mode) => MODE_LABELS[mode] || 'Game';

const formatDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

// Fetch the library for a specific user id and return it STAMPED with that id.
// Module-level and setState-free on purpose: the effects below own every state
// write, and only from a promise callback.
const loadLibrary = async (userId) => {
  const res = await listMyGames();
  return {
    userId,
    games: res.games || [],
    error: res.ok ? '' : (res.error || 'Could not load your games.'),
    schemaMissing: !!res.schemaMissing,
  };
};

/**
 * Play a saved game: a fresh document on the game's own record. Cross-document on
 * purpose (no state from the library or a previous game survives), `replace` so
 * Back from the game does not return to a stale grid.
 */
const playSavedGame = (game) => {
  if (!game?.id) return;
  window.location.replace(`/g/${encodeURIComponent(game.id)}?play=1`);
};

function GameCard({ game, onRename, onDelete, onVisibility, onThumbnailError, isCommunity = false }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(game.title || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  // Enter commits, and unmounting the input fires no blur — but a click on Save
  // DOES blur it first. One commit per editing session, whichever arrives first.
  const committedRef = useRef(false);

  useEffect(() => {
    if (editing && inputRef.current) {
      try { inputRef.current.focus({ preventScroll: true }); } catch { /* ignore */ }
      if (inputRef.current?.select) inputRef.current.select();
    }
  }, [editing]);

  // Card art is normally a real captured frame of the game (a PNG uploaded when
  // the game was saved — see game/frameCapture.js). This state only exists for
  // the rows that predate that, or whose upload never reached the store: those
  // fall back to the built-in world's own backdrop image, never to a flat
  // gradient. The client's verdict on a colour swatch: "there must be a frame
  // within the game, not just the sample color".
  const [thumbFailed, setThumbFailed] = useState(false);
  const themeKey = game?.config?.themeKey;
  const showImage = !!game?.thumbnail_url && !thumbFailed;

  const startEdit = () => {
    setDraft(game.title || '');
    setError('');
    committedRef.current = false;
    setEditing(true);
  };

  const commit = async (save) => {
    if (committedRef.current) return;
    committedRef.current = true;
    if (!save) { setEditing(false); return; }
    setBusy(true);
    setError('');
    const res = await renameGame(game.id, draft);
    setBusy(false);
    if (res.ok) {
      setEditing(false);
      onRename(game.id, res.title);
    } else {
      // Re-arm so the field stays editable and a retry is possible.
      committedRef.current = false;
      setError(res.error);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(true); }
    if (e.key === 'Escape') { e.preventDefault(); commit(false); }
  };

  const [toggling, setToggling] = useState(false);
  const [shareStatus, setShareStatus] = useState('idle');
  const [copyStatus, setCopyStatus] = useState('idle');
  // Versioned per what the preview card shows (see gameShareUrl).
  const urlFor = (visibility) => gameShareUrl(game.id, { visibility, title: game.title, artId: game.art_id, thumb: game.thumbnail_path });
  const [sharePrompt, setSharePrompt] = useState(null); // 'share' | 'copy' while asking to publish
  const [shareError, setShareError] = useState('');

  const toggleRemix = async () => {
    setToggling(true);
    const next = game.allow_remix !== true;
    const res = await setGameRemix(game.id, next);
    setToggling(false);
    if (res.ok) {
      if (onRename) onRename(game.id, game.title, undefined, res.allow_remix);
    } else {
      setError(res.error);
    }
  };

  const toggleVisibility = async () => {
    setToggling(true);
    const isPublic = game.visibility !== 'public';
    const res = await setGameVisibility(game.id, isPublic, { artId: game.art_id || null });
    setToggling(false);
    if (res.ok) {
      if (onRename) onRename(game.id, game.title, res.visibility);
    } else {
      alert(res.error || 'Failed to change visibility');
    }
  };

  const deliver = async (action, url) => {
    const res = action === 'copy'
      ? await copyLink(url)
      : await shareLink({ title: game.title, text: `Play "${game.title}" on PlayMint!`, url });
    if (!res.ok) return;
    if (action === 'copy') { setCopyStatus('copied'); setTimeout(() => setCopyStatus('idle'), 2500); }
    else { setShareStatus(res.method === 'share' ? 'shared' : 'copied'); setTimeout(() => setShareStatus('idle'), 2500); }
  };
  // A private game's link opens for nobody and previews as the generic card —
  // ask to publish first (the confirm click is the share sheet's gesture).
  const startShare = (action) => {
    if (!isCommunity && game.visibility === 'private') { setShareError(''); setSharePrompt(action); return; }
    deliver(action, urlFor(game.visibility));
  };
  const publishAndShare = async () => {
    const action = sharePrompt;
    const published = setGameVisibility(game.id, true, { artId: game.art_id || null });
    const shared = deliver(action, urlFor('public'));
    const res = await published;
    if (!res.ok) { setShareError(res.error || 'Could not make the game public.'); return; }
    if (onVisibility) onVisibility(game.id, 'public');
    setSharePrompt(null);
    await shared;
  };
  const handleShare = () => startShare('share');
  const handleCopy = () => startShare('copy');

  return (
    <article className={`pm-library__card${isCommunity ? ' pm-library__card--community' : ''}`}>
      <button
        type="button"
        className="pm-library__art"
        onClick={() => playSavedGame(game)}
        title={`Play ${game.title}`}
        aria-label={`Play ${game.title}`}
      >
        {isCommunity ? (
          <img src={game.thumbnail_url} alt="" onError={() => onThumbnailError(game)} />
        ) : showImage ? (
          <img
            src={game.thumbnail_url}
            alt=""
            loading="lazy"
            onError={(e) => {
              const retries = parseInt(e.target.dataset.retries || '0', 10);
              if (retries < 3) {
                e.target.dataset.retries = retries + 1;
                setTimeout(() => {
                  const url = new URL(game.thumbnail_url, window.location.origin);
                  url.searchParams.set('retry', Date.now());
                  e.target.src = url.toString();
                }, 1000 * (retries + 1));
              } else {
                setThumbFailed(true);
              }
            }}
          />
        ) : (
          <span
            className="pm-library__artFallback"
            style={{ backgroundImage: `url(${THEME_ART_URLS[themeKey || 'default']?.backdrop || THEME_ART_URLS.default.backdrop})` }}
            aria-hidden="true"
          />
        )}
        {isCommunity && <span className="pm-beta-mode-tag">{modeLabel(game.mode)}</span>}
        <span className="pm-library__playBadge" aria-hidden="true"><IconPlay /></span>
        {game.art_missing && !isCommunity && (
          <span
            className="pm-library__artMissing"
            title="This game's artwork is no longer stored. Play shows its built-in world; use Quick Edit to redraw it."
          >
            Artwork missing
          </span>
        )}
      </button>

      <div className="pm-library__body">
        {editing ? (
          <div className="pm-library__rename">
            <label className="pm-srOnly" htmlFor={`pm-lib-title-${game.id}`}>Title</label>
            <input
              id={`pm-lib-title-${game.id}`}
              ref={inputRef}
              className="pm-input pm-library__renameInput"
              value={draft}
              maxLength={80}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              onBlur={() => commit(true)}
              disabled={busy}
            />
            <div className="pm-library__renameActions">
              <button type="button" className="pm-btn pm-btn-primary" onMouseDown={(e) => e.preventDefault()} onClick={() => commit(true)} disabled={busy}>
                {busy ? '…' : 'Save'}
              </button>
              <button type="button" className="pm-btn pm-btn-muted" onMouseDown={(e) => e.preventDefault()} onClick={() => commit(false)} disabled={busy}>
                Cancel
              </button>
            </div>
            {error && <p className="pm-library__error" role="alert">{error}</p>}
          </div>
        ) : (
          <>
            <h2 className="pm-library__title" title={game.title}>
              {isCommunity ? <BetaLink to={`/g/${game.id}`}>{game.title}</BetaLink> : game.title}
            </h2>
            <p className="pm-library__meta">
              {!isCommunity && <span className="pm-library__mode">{modeLabel(game.mode)}</span>}
              {isCommunity && game.creator_name && (
                <span className="pm-library__date">by {game.creator_name}</span>
              )}
              {game.remix_parent_id && (
                <span className="pm-library__mode" style={{ color: 'var(--pm-accent-amber, #f59e0b)', borderColor: 'rgba(245, 158, 11, 0.4)' }} title="Remixed from an existing game">
                  <IconRemix /> Remixed
                </span>
              )}
              {formatDate((isCommunity && game.published_at) || game.updated_at || game.created_at) && (
                <span className="pm-library__date">{formatDate((isCommunity && game.published_at) || game.updated_at || game.created_at)}</span>
              )}
              {!isCommunity && (
                <button 
                  type="button" 
                  className="pm-library__visibility-toggle" 
                  onClick={toggleVisibility} 
                  disabled={toggling || busy || editing}
                  title={game.visibility === 'public' ? 'Public — Click to make private' : 'Private — Click to make public'}
                >
                  {game.visibility === 'public' ? (
                    <><IconGlobe /> <span>Public</span></>
                  ) : (
                    <><IconLock /> <span>Private</span></>
                  )}
                </button>
              )}
              {!isCommunity && (
                <button
                  type="button"
                  className="pm-library__visibility-toggle"
                  onClick={toggleRemix}
                  disabled={toggling || busy || editing}
                  title={game.allow_remix === true ? 'Others can remix this game — click to turn off' : 'Remixing is off — click to allow others to remix'}
                >
                  <IconRemix /> <span>Remix: {game.allow_remix === true ? 'On' : 'Off'}</span>
                </button>
              )}
              {game.visibility === 'public' && (
                <a
                  href={`/g/${game.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    fontSize: '0.75rem',
                    color: 'var(--pm-accent-teal, #14b8a6)',
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    background: 'rgba(20, 184, 166, 0.1)',
                    border: '1px solid rgba(20, 184, 166, 0.25)'
                  }}
                  title="Open public share page in a new tab"
                >
                  View Page ↗
                </a>
              )}
            </p>
          </>
        )}

        <ConfirmDialog
          open={!!sharePrompt}
          title="Make this game public?"
          message={`"${game.title}" is private: anyone you send the link to could not open it, and chat apps would show a generic PlayMint card. Make it public so the link works and shows the game's own preview? It will also appear in Community Games.`}
          error={shareError}
          danger={false}
          confirmLabel={sharePrompt === 'copy' ? 'Make public & copy link' : 'Make public & share'}
          onCancel={() => setSharePrompt(null)}
          onConfirm={publishAndShare}
        />
        <div className="pm-library__actions">
          <button type="button" className="pm-btn pm-btn-primary pm-library__play" onClick={() => playSavedGame(game)}>
            <IconPlay /> Play
          </button>
          {/* Community cards always show the creator's remix choice, so a
              visitor knows BEFORE opening the page (client 2026-11-04). */}
          {isCommunity && (game.allow_remix === true ? (
            <button
              type="button"
              className="pm-btn pm-btn-outline"
              onClick={() => {
                navigate(`/g/${game.id}`);
              }}
              title="View public details and remix"
            >
              <IconRemix /> Remix
            </button>
          ) : (
            <button
              type="button"
              className="pm-btn pm-btn-outline"
              disabled
              aria-disabled="true"
              style={{ opacity: 0.5, cursor: 'not-allowed' }}
              title="The creator turned remixing off for this game"
            >
              <IconRemix /> Remix: Off
            </button>
          ))}
          <button
            type="button"
            className="pm-btn pm-btn-outline"
            onClick={handleShare}
            title={game.visibility === 'public' ? 'Share the public link' : 'Share link (note: game is currently private)'}
          >
            <IconShare /> {shareStatus === 'copied' ? 'Copied!' : shareStatus === 'shared' ? 'Shared!' : 'Share'}
          </button>
          <button
            type="button"
            className="pm-btn pm-btn-outline"
            onClick={handleCopy}
            title={game.visibility === 'public' ? 'Copy the public game link' : 'Copy link (note: game is currently private)'}
          >
            {copyStatus === 'copied' ? '✓ Copied' : 'Copy Link'}
          </button>
          {!isCommunity && (
            <>
              <button type="button" className="pm-btn pm-btn-outline" onClick={startEdit} disabled={busy || editing}>
                Rename
              </button>
              <button type="button" className="pm-btn pm-btn-danger" onClick={() => onDelete(game)} disabled={busy}>
                Delete
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export function MyGamesPage() {
  const { status, user, displayName, openSignIn } = useAuth();

  // The loaded library is stored WITH the user id it belongs to, and rendered
  // only while that id still matches. Two reasons, one mechanism:
  //   • a sign-out → sign-in as someone else in the same tab can never show the
  //     previous account's rows, not even for the few hundred ms a refetch takes;
  //   • the load effect only ever writes state from a promise callback, which is
  //     where a fetch is allowed to report back.
  const [loaded, setLoaded] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const mine = loaded && loaded.userId === user?.id ? loaded : null;
  const games = mine?.games || [];
  const loading = !mine;
  const error = mine?.error || '';
  const schemaMissing = !!mine?.schemaMissing;

  const refreshKey = status === 'authed' ? (user?.id || null) : null;

  // A save fired while a game is running dispatches this, so the grid is current
  // the moment the user walks in rather than showing a pre-save snapshot.
  useEffect(() => {
    if (refreshKey === null) return undefined;
    let current = true;
    let request = 0;
    const refresh = () => {
      const next = ++request;
      loadLibrary(refreshKey).then((result) => {
        if (current && next === request) setLoaded(result);
      });
    };
    refresh();
    window.addEventListener('pm-games-changed', refresh);
    return () => {
      current = false;
      window.removeEventListener('pm-games-changed', refresh);
    };
  }, [refreshKey]);

  const handleRenamed = (id, title, visibility, allowRemix) => {
    setLoaded((prev) => (prev ? { ...prev, games: prev.games.map((g) => (g.id === id ? { ...g, title, ...(visibility ? { visibility } : {}), ...(allowRemix !== undefined ? { allow_remix: allowRemix } : {}) } : g)) } : prev));
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError('');
    const res = await deleteGame(pendingDelete.id);
    setDeleting(false);
    if (res.ok) {
      setLoaded((prev) => (prev ? { ...prev, games: prev.games.filter((g) => g.id !== pendingDelete.id) } : prev));
      setPendingDelete(null);
    } else {
      setDeleteError(res.error);
    }
  };

  return (
    <main className="pm-beta-account-page">
      <section className="pm-beta-account-card pm-beta-library">
        <header>
          <h1>My Games</h1>
          <p>Your worlds, all in one place.</p>
          {status === 'authed' && <BetaLink to="/create" className="pm-btn pm-btn-primary">Create a game</BetaLink>}
        </header>
        {status === 'loading' && <p className="pm-route__text">Loading your account…</p>}

        {status === 'disabled' && (
          <p className="pm-route__text">Accounts are not enabled on this deployment.</p>
        )}

        {status === 'guest' && (
          <div className="pm-beta-library-guest">
            <IconGamepad />
            <h2>Your adventures belong here.</h2>
            <p>Sign in to save, manage, and publish your games.</p>
            <div className="pm-route__actions">
              <button type="button" className="pm-btn pm-btn-primary" onClick={() => openSignIn('my-games')}>Sign in</button>
              <BetaLink to="/explore" className="pm-btn pm-btn-muted">Explore community games</BetaLink>
            </div>
          </div>
        )}

        {status === 'authed' && (
          <>
            <p className="pm-route__text">
              Signed in as <strong>{displayName}</strong>. Games you generate are saved here automatically.
            </p>

            {error && !schemaMissing && (
              <p className="pm-library__error" role="alert">{error}</p>
            )}
            {schemaMissing && (
              <p className="pm-library__error" role="alert">
                Your game library is unavailable on this deployment.
              </p>
            )}

            {loading && <p className="pm-route__text">Loading your games…</p>}

            {!loading && !schemaMissing && games.length === 0 && !error && (
              <div className="pm-card pm-route__card">
                <p className="pm-route__text">Nothing saved yet. Make a game and it lands here on its own.</p>
              </div>
            )}

            {!loading && games.length > 0 && (
              <div className="pm-library__grid">
                {games.map((game) => (
                  <GameCard
                    key={game.id}
                    game={game}
                    onRename={handleRenamed}
                    onVisibility={(id, visibility) => handleRenamed(id, game.title, visibility)}
                    onDelete={(g) => { setDeleteError(''); setPendingDelete(g); }}
                  />
                ))}
              </div>
            )}
          </>
        )}

        <ConfirmDialog
          open={!!pendingDelete}
          title="Delete this game?"
          message={pendingDelete
            ? `“${pendingDelete.title}” will be removed from My Games. You can always share the link again to keep it.`
            : ''}
          error={deleteError}
          confirmLabel="Delete"
          busy={deleting}
          onCancel={() => { if (!deleting) { setPendingDelete(null); setDeleteError(''); } }}
          onConfirm={confirmDelete}
        />
      </section>
    </main>
  );
}

export function RouteStubPage() {
  return (
    <main>
      <BetaHero title="Page not found" />
      <div className="pm-beta-width pm-beta-section">
        <BetaLink to="/" className="pm-btn pm-btn-primary">Back to PlayMint</BetaLink>
      </div>
    </main>
  );
}

export function ExplorePage() {
  return (
    <main>
      <BetaHero title="Explore Community Games" subtitle="Play, discover, and remix worlds made by creators like you." />
      <section className="pm-beta-width pm-beta-catalogue">
        <CommunityCatalogue />
      </section>
    </main>
  );
}

export function CommunityCatalogue({ compact = false }) {
  const [sort, setSort] = useState('updated');
  const [search, setSearch] = useState('');
  const [catalogue, setCatalogue] = useState(null);
  const [retry, setRetry] = useState(0);
  const thumbnailChecks = useRef(new Map());
  const hasSelection = !compact || FEATURED_GAME_IDS.length > 0;

  useEffect(() => {
    if (!hasSelection) return undefined;
    const checks = thumbnailChecks.current;
    let controller;
    const load = async () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const result = await listPublicGames({
        sort,
        ...(compact ? { ids: FEATURED_GAME_IDS, limit: FEATURED_GAME_IDS.length } : {})
      });
      if (signal.aborted) return;

      setCatalogue({ sort, retry, result, ratings: {} });
      const games = result.games || [];
      let index = 0;
      const checkNext = async () => {
        while (!signal.aborted && index < games.length) {
          const game = games[index++];
          let rating;
          if (!game.thumbnail_path || REJECTED_THUMBNAILS.has(game.thumbnail_path)) {
            rating = 'missing';
          } else if (!game.thumbnail_url) {
            rating = 'review';
          } else {
            rating = checks.get(game.thumbnail_url) || await inspectCommunityThumbnail(game.thumbnail_url, signal);
            if (signal.aborted) return;
            if (rating !== 'review') checks.set(game.thumbnail_url, rating);
          }
          setCatalogue((previous) => ({
            ...previous,
            ratings: { ...previous.ratings, [game.id]: rating },
          }));
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, games.length) }, checkNext));
    };
    load();
    window.addEventListener('pm-games-changed', load);
    return () => {
      controller?.abort();
      window.removeEventListener('pm-games-changed', load);
    };
  }, [compact, hasSelection, retry, sort]);

  if (!hasSelection) {
    return <p className="pm-beta-catalogue-status">The featured selection is being reviewed. Explore the community catalogue to find PlayMint games.</p>;
  }

  const ready = catalogue?.sort === sort && catalogue.retry === retry ? catalogue : null;
  const result = ready?.result;
  const term = search.trim().toLocaleLowerCase();
  const games = (result?.games || []).filter((game) =>
    [game.title, game.creator_name, modeLabel(game.mode)].some((value) => value?.toLocaleLowerCase().includes(term))
  );
  const visible = games.filter((game) => ready.ratings[game.id] === 'valid');
  const needsReview = games.filter((game) => ready.ratings[game.id] === 'review');
  const pending = games.some((game) => !ready.ratings[game.id]);

  const markForReview = (game) => {
    thumbnailChecks.current.delete(game.thumbnail_url);
    setCatalogue((previous) => previous?.result === result
      ? { ...previous, ratings: { ...previous.ratings, [game.id]: 'review' } }
      : previous);
  };

  return (
    <>
      {!compact && (
        <label className="pm-beta-search">
          <IconSearch /><span className="pm-srOnly">Search worlds</span>
          <input type="search" placeholder="Search worlds" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
      )}
      <div className="pm-beta-sorts" role="group" aria-label="Game order">
        {[['updated', 'Recently updated'], ['new', 'New']].map(([value, label]) => (
          <button key={value} type="button" aria-pressed={sort === value} onClick={() => setSort(value)}>{label}</button>
        ))}
      </div>
      {(!result || pending) && !visible.length && <p className="pm-beta-catalogue-status" role="status">Loading community previews…</p>}
      {result && !result.ok && (
        <div className="pm-beta-catalogue-status" role="status">
          <p>Community games are unavailable{result.configured === false ? ' on this deployment' : ' right now'}.</p>
          {result.configured !== false && <button className="pm-btn pm-btn-muted" type="button" onClick={() => setRetry((value) => value + 1)}>Try again</button>}
        </div>
      )}
      {visible.length > 0 && (
        <div className="pm-library__grid">{(compact ? visible.slice(0, 3) : visible).map((game) => (
          <GameCard key={game.id} game={game} isCommunity onThumbnailError={markForReview} />
        ))}</div>
      )}
      {result?.ok && !pending && !visible.length && (
        <p className="pm-beta-catalogue-status" role="status">
          {term && !games.length ? 'No worlds match your search.' : 'No games with verified previews to show yet.'}
        </p>
      )}
      {!compact && needsReview.length > 0 && (
        <details className="pm-beta-preview-review">
          <summary>More community games ({needsReview.length})</summary>
          <p>These games are playable from their public pages. Their thumbnails are awaiting review.</p>
          <ul>
            {needsReview.map((game) => (
              <li key={game.id}>
                <BetaLink to={`/g/${game.id}`}>{game.title}</BetaLink>
                <span>{modeLabel(game.mode)}{game.creator_name && ` · ${game.creator_name}`}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
