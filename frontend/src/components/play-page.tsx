import React, { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button, ButtonDropdown, DropdownItem, DropdownMenu, DropdownToggle } from "reactstrap";

import { Store } from "redux";
import { createWorld, fetchWorld, updateWorldInfo } from "../actions/main-actions";
import { updatePlaybackState } from "../editor/actions/ui-actions";
import { DESCRIPTION_MAX_LENGTH } from "../editor/constants/constants";
import { RootPlayer } from "../editor/root-player";
import { getCurrentStage } from "../editor/utils/selectors";
import { useAppSelector } from "../hooks/redux";
import { useDismissibleMenu } from "../hooks/useDismissibleMenu";
import { FULLSCREEN_SHORTCUT_LABEL, useFullscreen } from "../hooks/useFullscreen";
import { usePageTitle } from "../hooks/usePageTitle";
import { makeRequest } from "../helpers/api";
import { EditorState, Game } from "../types";
import PageMessage from "./common/page-message";

import "./play-page.scss";

/**
 * Whether the signed-in player already has a remix of this game in My Games.
 * Asked only when they go to copy it. If it can't be found out, the copy goes
 * ahead without asking.
 */
async function alreadyCopied(worldId: number) {
  try {
    const mine = await makeRequest<Game[]>(`/worlds`, { query: { user: "me" } });
    return mine.some((w) => w.forkParent?.id === worldId);
  } catch {
    return false;
  }
}

const PlayPage: React.FC = () => {
  const { worldId } = useParams<{ worldId: string }>();
  // Authors play their latest save from My Games and the editor. Everyone,
  // the author included, gets the published version anywhere else.
  const [searchParams] = useSearchParams();
  const version = searchParams.get("version") === "latest" ? "latest" : "published";
  const dispatch = useDispatch();

  const me = useAppSelector((state) => state.me);
  const worlds = useAppSelector((state) => state.worlds);

  const world = worlds && worldId ? worlds[worldId] : null;

  const [immersive, setImmersive] = useState(false);
  const { menuProps, open: menuOpen, toggle: toggleMenu } = useDismissibleMenu("player");
  /** Bumped by Restart, which rebuilds the game from the saved world. */
  const [session, setSession] = useState(0);
  const enteringFullscreenRef = useRef(false);
  const editorStoreRef = useRef<Store | null>(null);
  const {
    containerRef,
    isFullscreen,
    canFullscreen,
    enter: enterFullscreen,
    exit: exitFullscreen,
    toggle: toggleFullscreen,
  } = useFullscreen<HTMLDivElement>({ shortcut: true });

  useEffect(() => {
    if (worldId) {
      dispatch(fetchWorld(Number(worldId), version));
    }
  }, [worldId, version, dispatch]);

  usePageTitle(world?.name);

  // When the user exits fullscreen while immersive (Escape key, Safari
  // controls, the toggle button, etc.), also leave immersive mode so the
  // landing overlay with navigation links reappears. Only on the way *out* of
  // fullscreen: on a phone without fullscreen, or when the browser refuses it,
  // the game plays immersive without ever being fullscreen, and checking
  // "immersive but not fullscreen" would stop it the moment it started.
  const wasFullscreenRef = useRef(false);
  useEffect(() => {
    const leftFullscreen = wasFullscreenRef.current && !isFullscreen;
    wasFullscreenRef.current = isFullscreen;
    if (leftFullscreen && immersive && !enteringFullscreenRef.current) {
      if (editorStoreRef.current) {
        editorStoreRef.current.dispatch(updatePlaybackState({ running: false }));
      }
      setImmersive(false);
    }
  }, [isFullscreen, immersive]);

  const startPlayback = useCallback(() => {
    if (editorStoreRef.current) {
      editorStoreRef.current.dispatch(updatePlaybackState({ running: true }));
    }
  }, []);

  /**
   * Leaves the landing overlay for the game, going fullscreen where the
   * browser allows. Resolves once the game should start ticking: right away,
   * or after the fullscreen transition animation has had time to finish.
   */
  const enterImmersive = useCallback((): Promise<void> => {
    setImmersive(true);

    // Silently falls back on platforms that don't support it (e.g. iPhone iOS Safari).
    if (!canFullscreen) {
      return Promise.resolve();
    }
    // Guard against the exit-fullscreen effect firing during the async transition
    enteringFullscreenRef.current = true;
    return enterFullscreen().then(
      () => {
        enteringFullscreenRef.current = false;
        return new Promise<void>((resolve) => setTimeout(resolve, 400));
      },
      () => {
        enteringFullscreenRef.current = false;
      },
    );
  }, [canFullscreen, enterFullscreen]);

  const onPlay = useCallback(() => {
    enterImmersive().then(startPlayback);
  }, [enterImmersive, startPlayback]);

  /**
   * What a restarted game waits for before it starts: going fullscreen, when
   * restarted from the landing overlay. Null when the restarted game should
   * stay stopped.
   */
  const restartReadyRef = useRef<Promise<void> | null>(null);

  // RootPlayer hands over its new store in an effect, which runs before this
  // one (children's effects go first), so the restarted game is the one we start.
  useEffect(() => {
    if (session > 0 && restartReadyRef.current) {
      restartReadyRef.current.then(startPlayback);
    }
  }, [session, startPlayback]);

  // Restart doesn't change whether the game is playing: a running game keeps
  // running from the start, and a stopped one stays stopped. From the landing
  // overlay, Restart also starts playing, like Play does.
  const onRestart = useCallback(() => {
    if (immersive) {
      const state = editorStoreRef.current?.getState() as EditorState | undefined;
      restartReadyRef.current = state?.ui.playback.running ? Promise.resolve() : null;
    } else {
      restartReadyRef.current = enterImmersive();
    }
    setSession((s) => s + 1);
  }, [immersive, enterImmersive]);

  const onExitImmersive = useCallback(() => {
    // Stop playback
    if (editorStoreRef.current) {
      editorStoreRef.current.dispatch(updatePlaybackState({ running: false }));
    }
    exitFullscreen();
    setImmersive(false);
  }, [exitFullscreen]);

  const isOwner = me && me.id === world?.userId;

  // The author copies the version they're playing. Anyone else remixes it, if
  // the author allows it.
  const canCopy = isOwner || world?.allowCopies !== false;
  const onCopy = async () => {
    if (!world) return;
    if (
      isOwner &&
      !window.confirm(
        "You made this game, so you can already find it in My Games. Are you sure you want to make a copy of it?",
      )
    ) {
      return;
    }
    if (
      !isOwner &&
      me &&
      (await alreadyCopied(world.id)) &&
      !window.confirm(
        "You've already made a copy of this game. Are you sure you want to make another one?",
      )
    ) {
      return;
    }
    if (isOwner) {
      dispatch(createWorld({ from: world.id, version: world.version }));
    } else {
      dispatch(createWorld({ from: world.id, fork: "true" }));
    }
  };

  // The author can fix the title, description and credits right here, where
  // they're looking at them, instead of unpublishing and publishing again.
  // Whether players may copy the game is a setting on the game, so it's only
  // offered with the published game's info, not the author's latest save.
  const [editingInfo, setEditingInfo] = useState<{
    name: string;
    description: string;
    credits: string;
    allowCopies: boolean;
  } | null>(null);
  const [savingInfo, setSavingInfo] = useState(false);
  const onSaveInfo = async () => {
    if (!world || !editingInfo || !editingInfo.name.trim()) return;
    setSavingInfo(true);
    try {
      await dispatch(
        updateWorldInfo(
          world.id,
          {
            name: editingInfo.name.trim(),
            description: editingInfo.description.trim() || null,
            credits: editingInfo.credits.trim() || null,
            allowCopies: world.version === "published" ? editingInfo.allowCopies : undefined,
          },
          world.version,
        ),
      );
      setEditingInfo(null);
    } catch {
      window.alert("Sorry, your changes couldn't be saved. Please try again.");
    } finally {
      setSavingInfo(false);
    }
  };
  const [currentStageName, setCurrentStageName] = useState<string | null>(null);

  useEffect(() => {
    const store = editorStoreRef.current;
    if (!store) return;
    const update = () => {
      const state = store.getState() as EditorState;
      setCurrentStageName(getCurrentStage(state)?.name ?? null);
    };
    update();
    return store.subscribe(update);
  }, [world, session]);

  if (!world || !world.data) {
    return <PageMessage text="Loading..." />;
  }

  return (
    <div
      ref={containerRef}
      className={`play-page ${immersive ? "play-page--immersive" : "play-page--landing"}`}
    >
      {/* Top bar - always visible */}
      <div className="play-top-bar">
        <div className="play-top-bar__brand-group">
          <div className="play-top-bar__actions">
            <ButtonDropdown {...menuProps} isOpen={menuOpen} toggle={toggleMenu}>
              <DropdownToggle size="sm" outline aria-label="Player menu">
                <i className="fa fa-ellipsis-v" />
              </DropdownToggle>
              <DropdownMenu>
                {immersive && (
                  <DropdownItem onClick={onExitImmersive}>
                    <i className="fa fa-info-circle fa-fw" style={{ marginRight: 8 }} />
                    Back to Game Info
                  </DropdownItem>
                )}
                <DropdownItem onClick={onRestart}>
                  <i className="fa fa-refresh fa-fw" style={{ marginRight: 8 }} />
                  Restart Game
                </DropdownItem>
                {canFullscreen && (
                  <DropdownItem
                    onClick={toggleFullscreen}
                    style={{ display: "flex", alignItems: "center" }}
                  >
                    <i
                      className={`fa ${isFullscreen ? "fa-compress" : "fa-expand"} fa-fw`}
                      style={{ marginRight: 8 }}
                    />
                    {isFullscreen ? "Exit Full Screen" : "Show Full Screen"}
                    <span style={{ marginLeft: "auto", paddingLeft: 24, opacity: 0.5 }}>
                      {FULLSCREEN_SHORTCUT_LABEL}
                    </span>
                  </DropdownItem>
                )}
                {canCopy && (
                  <>
                    <DropdownItem divider />
                    <DropdownItem onClick={onCopy}>
                      <i className="fa fa-copy fa-fw" style={{ marginRight: 8 }} />
                      Copy to My Games
                    </DropdownItem>
                  </>
                )}
                {isOwner && (
                  <DropdownItem onClick={() => (window.location.href = `/editor/${world.id}`)}>
                    <i className="fa fa-pencil fa-fw" style={{ marginRight: 8 }} />
                    Edit in My Games
                  </DropdownItem>
                )}
                <DropdownItem divider />
                <DropdownItem onClick={() => (window.location.href = "/")}>
                  <i
                    className="fa fa-sign-out fa-fw fa-flip-horizontal"
                    style={{ marginRight: 8 }}
                  />
                  Exit
                </DropdownItem>
              </DropdownMenu>
            </ButtonDropdown>
          </div>
          <span className="play-top-bar__brand">Codako</span>
        </div>
        <div className="play-top-bar__title">
          <span>{world.name}</span>
          {" by "}
          <Link to={`/u/${world.user.username}`}>{world.user.username}</Link>
          {currentStageName && <span className="play-top-bar__stage">: {currentStageName}</span>}
        </div>
      </div>

      {isOwner && world.version === "latest" && (
        <div className="play-construction-banner">
          <i className="fa fa-wrench" /> Under construction: you&apos;re playing your latest save.{" "}
          {world.published ? (
            <Link to={`/play/${world.id}`}>Play the published version</Link>
          ) : (
            "Players can't see this game until you publish it."
          )}
        </div>
      )}

      {/* Stage area - always rendered, fills available space.
          Always pass immersive so the stage scales to fit even behind the landing overlay. */}
      <div className="play-stage-area">
        <RootPlayer
          world={world}
          editorStoreRef={editorStoreRef}
          immersive
          session={session}
          onRestart={onRestart}
        />
      </div>

      {/* Landing overlay - shown before play, fades out on play */}
      <div className={`play-landing ${immersive ? "play-landing--hidden" : ""}`}>
        <div className="play-landing__backdrop" />
        <div className="play-landing__content">
          {world.thumbnail && (
            <div className="play-landing__thumbnail">
              <img src={world.thumbnail} alt={world.name} />
            </div>
          )}
          {editingInfo ? (
            <input
              className="play-landing__title-input"
              value={editingInfo.name}
              maxLength={100}
              placeholder="Title"
              aria-label="Title"
              onChange={(e) => setEditingInfo({ ...editingInfo, name: e.target.value })}
            />
          ) : (
            <h2 className="play-landing__title">{world.name}</h2>
          )}
          <div className="play-landing__meta">
            {world.credits && !editingInfo ? (
              <>
                <span className="play-landing__credits">Credits: {world.credits}</span>
                <span className="play-landing__publisher">
                  Published by: <Link to={`/u/${world.user.username}`}>{world.user.username}</Link>
                </span>
              </>
            ) : (
              <span>
                by <Link to={`/u/${world.user.username}`}>{world.user.username}</Link>
              </span>
            )}
            {world.forkParent && world.forkParent.user && (
              <span className="play-landing__remix-info">
                {" remixed from "}
                <Link to={`/play/${world.forkParent.id}`}>
                  {world.forkParent.user.username}/{world.forkParent.name}
                </Link>
              </span>
            )}
          </div>
          {editingInfo ? (
            <div className="play-landing__edit-info">
              <input
                value={editingInfo.credits}
                maxLength={100}
                placeholder="Credits - who made this game? (optional)"
                aria-label="Credits"
                onChange={(e) => setEditingInfo({ ...editingInfo, credits: e.target.value })}
              />
              <textarea
                value={editingInfo.description}
                maxLength={DESCRIPTION_MAX_LENGTH}
                rows={3}
                placeholder="Describe your game - how to play, who made it..."
                aria-label="Description"
                onChange={(e) => setEditingInfo({ ...editingInfo, description: e.target.value })}
              />
              <div className="play-landing__edit-info-count">
                {editingInfo.description.length} / {DESCRIPTION_MAX_LENGTH}
              </div>
              {world.version === "published" && (
                <label className="play-landing__edit-info-allow-copies">
                  <input
                    type="checkbox"
                    checked={editingInfo.allowCopies}
                    onChange={(e) =>
                      setEditingInfo({ ...editingInfo, allowCopies: e.target.checked })
                    }
                  />
                  Let other players copy this game
                </label>
              )}
              <div className="play-landing__edit-info-buttons">
                <Button size="sm" outline color="light" onClick={() => setEditingInfo(null)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  color="primary"
                  disabled={savingInfo || !editingInfo.name.trim()}
                  onClick={onSaveInfo}
                >
                  {savingInfo ? "Saving…" : "Save"}
                </Button>
              </div>
            </div>
          ) : (
            <>
              {world.description && (
                <p className="play-landing__description">{world.description}</p>
              )}
              {isOwner && (
                <button
                  className="play-landing__edit-info-link"
                  onClick={() =>
                    setEditingInfo({
                      name: world.name,
                      description: world.description ?? "",
                      credits: world.credits ?? "",
                      allowCopies: world.allowCopies !== false,
                    })
                  }
                >
                  <i className="fa fa-pencil" /> Edit title, credits &amp; description
                </button>
              )}
            </>
          )}
          <button className="play-landing__play-btn" onClick={onPlay}>
            <i className="fa fa-play" />
            <span>Play</span>
          </button>
          <div className="play-landing__stats">
            <span>
              <i className="fa fa-gamepad" /> {world.playCount} plays
            </span>
            <span>
              <i className="fa fa-code-fork" /> {world.forkCount} remixes
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlayPage;
