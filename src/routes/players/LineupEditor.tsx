import {
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import type { LeagueTeam } from '../../models/leagueData';
import type { LineupPlayer, TeamSide } from '../../models/leagueNight';
import { sumRunAverages } from '../../domain/leagueRules';

const MISSING_PLAYER_VALUE = 'missing-player';

interface LineupEditorProps {
  side: TeamSide;
  team: LeagueTeam;
  lineup: LineupPlayer[];
  substituteAverage: number;
  onChange: (lineup: LineupPlayer[]) => void;
}

function LineupEditor({ side, team, lineup, substituteAverage, onChange }: LineupEditorProps) {
  const sideName = side === 'home' ? 'Home' : 'Away';
  const [draggedSlot, setDraggedSlot] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{ slot: number; before: boolean } | null>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const previousRects = useRef<Map<string, DOMRect> | null>(null);
  const animateNextRender = useRef(false);

  function updateEntry(slot: number, entry: LineupPlayer) {
    onChange(lineup.map((current) => current.slot === slot ? entry : current));
  }

  function moveEntry(fromSlot: number, toSlot: number, before: boolean) {
    if (fromSlot === toSlot) return;
    const reordered = [...lineup].sort((a, b) => a.slot - b.slot);
    const fromIndex = reordered.findIndex((entry) => entry.slot === fromSlot);
    const toIndex = reordered.findIndex((entry) => entry.slot === toSlot);
    if (fromIndex < 0 || toIndex < 0) return;

    previousRects.current = new Map(
      [...rowRefs.current].map(([key, element]) => [key, element.getBoundingClientRect()]),
    );
    animateNextRender.current = true;
    const [entry] = reordered.splice(fromIndex, 1);
    let insertionIndex = toIndex + (before ? 0 : 1);
    if (fromIndex < insertionIndex) insertionIndex -= 1;
    reordered.splice(insertionIndex, 0, entry);
    onChange(reordered.map((current, index) => ({ ...current, slot: index + 1 })));
  }

  function handleDragStart(event: DragEvent<HTMLButtonElement>, slot: number) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(slot));
    const row = event.currentTarget.closest('.lineup-slot');
    if (row) {
      const bounds = row.getBoundingClientRect();
      event.dataTransfer.setDragImage(row, event.clientX - bounds.left, event.clientY - bounds.top);
    }
    setDraggedSlot(slot);
    setDropTarget(null);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, targetSlot: number) {
    event.preventDefault();
    const sourceSlot = draggedSlot ?? Number(event.dataTransfer.getData('text/plain'));
    const bounds = event.currentTarget.getBoundingClientRect();
    const before = dropTarget?.slot === targetSlot
      ? dropTarget.before
      : event.clientY < bounds.top + bounds.height / 2;
    moveEntry(sourceSlot, targetSlot, before);
    setDraggedSlot(null);
    setDropTarget(null);
  }

  const orderedLineup = [...lineup].sort((a, b) => a.slot - b.slot);

  useLayoutEffect(() => {
    if (!animateNextRender.current) return;
    animateNextRender.current = false;
    const oldRects = previousRects.current;
    previousRects.current = null;
    if (!oldRects) return;

    const movedRows: HTMLDivElement[] = [];
    for (const [key, element] of rowRefs.current) {
      const oldRect = oldRects.get(key);
      if (!oldRect) continue;
      const newRect = element.getBoundingClientRect();
      const x = oldRect.left - newRect.left;
      const y = oldRect.top - newRect.top;
      if (x === 0 && y === 0) continue;
      element.style.transition = 'none';
      element.style.transform = `translate(${x}px, ${y}px)`;
      movedRows.push(element);
    }

    if (movedRows.length === 0) return;
    void movedRows[0].offsetHeight;
    const frame = window.requestAnimationFrame(() => {
      for (const element of movedRows) {
        element.style.transition = '';
        element.style.transform = '';
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [lineup]);

  function handlePlayerChange(
    event: ChangeEvent<HTMLSelectElement>,
    entry: LineupPlayer,
  ) {
    const selected = event.target.value;
    if (selected === '') {
      updateEntry(entry.slot, {
        slot: entry.slot,
        playerId: null,
        name: '',
        runningAverage: 0,
        substitute: false,
        missingPlayer: false,
      });
      return;
    }

    if (selected === MISSING_PLAYER_VALUE) {
      updateEntry(entry.slot, {
        slot: entry.slot,
        playerId: null,
        name: 'Missing Player',
        runningAverage: 0,
        substitute: false,
        missingPlayer: true,
      });
      return;
    }

    if (selected === 'substitute') {
      updateEntry(entry.slot, {
        slot: entry.slot,
        playerId: null,
        name: '',
        runningAverage: substituteAverage,
        substitute: true,
        missingPlayer: false,
      });
      return;
    }

    const player = team.players.find((candidate) => candidate.id === Number(selected));
    if (!player) return;
    updateEntry(entry.slot, {
      slot: entry.slot,
      playerId: player.id,
      name: player.name,
      runningAverage: player.runningAverage,
      substitute: false,
      missingPlayer: false,
    });
  }

  return (
    <section className={`lineup-panel lineup-panel-${side} panel`}>
      <div className="lineup-heading">
        <div>
          <p className="eyebrow">{sideName} team</p>
          <h2>{team.name}</h2>
        </div>
        <p className="lineup-average">
          Run average total <strong>{sumRunAverages(lineup).toFixed(1)}</strong>
        </p>
      </div>
      <div className="lineup-slots">
        {orderedLineup.map((entry) => {
          const slotName = `${side === 'home' ? 'H' : 'V'}${entry.slot}`;
          const rowKey = entry.playerId ?? (entry.substitute
            ? `substitute-${entry.slot}`
            : entry.missingPlayer
              ? `missing-${entry.slot}`
              : `empty-${entry.slot}`);
          const usedByOtherSlot = new Set(
            lineup
              .filter((candidate) => candidate.slot !== entry.slot)
              .map((candidate) => candidate.playerId)
              .filter((id): id is number => id !== null),
          );
          const selectedValue = entry.substitute
            ? 'substitute'
            : entry.missingPlayer
            ? MISSING_PLAYER_VALUE
              : entry.playerId?.toString() ?? '';

          return (
            <div
              className={`lineup-slot${dropTarget?.slot === entry.slot ? ` is-drop-${dropTarget.before ? 'before' : 'after'}` : ''}${draggedSlot === entry.slot ? ' is-dragging' : ''}`}
              key={rowKey}
              role="group"
              aria-label={`${slotName} lineup position`}
              ref={(element) => {
                if (element) rowRefs.current.set(String(rowKey), element);
                else rowRefs.current.delete(String(rowKey));
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                const bounds = event.currentTarget.getBoundingClientRect();
                const before = event.clientY < bounds.top + bounds.height / 2;
                setDropTarget((current) => current?.slot === entry.slot && current.before === before
                  ? current
                  : { slot: entry.slot, before });
              }}
              onDrop={(event) => handleDrop(event, entry.slot)}
            >
              <div className="slot-controls">
                <button
                  className="lineup-drag-handle"
                  type="button"
                  draggable
                  aria-label={`Drag to reorder ${slotName}`}
                  onDragStart={(event) => handleDragStart(event, entry.slot)}
                  onDragEnd={() => {
                    setDraggedSlot(null);
                    setDropTarget(null);
                  }}
                >
                  <svg aria-hidden="true" viewBox="0 0 16 16" focusable="false">
                    <circle cx="5" cy="4" r="1.25" />
                    <circle cx="11" cy="4" r="1.25" />
                    <circle cx="5" cy="8" r="1.25" />
                    <circle cx="11" cy="8" r="1.25" />
                    <circle cx="5" cy="12" r="1.25" />
                    <circle cx="11" cy="12" r="1.25" />
                  </svg>
                </button>
                <span className="slot-label">{slotName}</span>
              </div>
              <label>
                <span className="visually-hidden">
                  {slotName} player
                </span>
                <select
                  aria-label={`${slotName} player`}
                  value={selectedValue}
                  onChange={(event) => handlePlayerChange(event, entry)}
                >
                  <option value="">No player selected</option>
                  <option value="substitute">Substitute</option>
                  <option value={MISSING_PLAYER_VALUE}>Missing Player</option>
                  {team.players
                    .filter((player) => !usedByOtherSlot.has(player.id))
                    .map((player) => (
                      <option key={player.id} value={player.id}>
                        {player.name}
                      </option>
                    ))}
                </select>
              </label>
              {entry.substitute ? (
                <label className="sub-name-field">
                  <span className="visually-hidden">
                    {slotName} substitute name
                  </span>
                  <input
                    aria-label={`${slotName} substitute name`}
                    placeholder="Substitute name"
                    value={entry.name}
                    onChange={(event) => updateEntry(entry.slot, {
                      ...entry,
                      name: event.target.value,
                    })}
                  />
                </label>
              ) : (
                <span className="slot-average">
                  {entry.name ? `${entry.name} · ` : ''}{entry.runningAverage.toFixed(1)}
                </span>
              )}
              {entry.substitute && (
                <span className="slot-average">Run average: {entry.runningAverage.toFixed(1)}</span>
              )}
            </div>
          );
        })}
      </div>
      <p className="helper-text">
        A substitute uses the highest average among selected players on either team
        ({substituteAverage.toFixed(1)}).
      </p>
      <p className="helper-text">
        A Missing Player automatically loses each game 10–0.
      </p>
    </section>
  );
}

export default LineupEditor;
