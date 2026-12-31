import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { ChangeEvent } from 'react';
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

interface SortableLineupSlotProps {
  team: LeagueTeam;
  entry: LineupPlayer;
  lineup: LineupPlayer[];
  slotName: string;
  onPlayerChange: (event: ChangeEvent<HTMLSelectElement>, entry: LineupPlayer) => void;
  onEntryChange: (entry: LineupPlayer) => void;
}

function lineupItemId(entry: LineupPlayer): UniqueIdentifier {
  if (entry.playerId !== null) return `player-${entry.playerId}`;
  if (entry.substitute) return `substitute-${entry.slot}`;
  if (entry.missingPlayer) return `missing-${entry.slot}`;
  return `empty-${entry.slot}`;
}

function SortableLineupSlot({
  team,
  entry,
  lineup,
  slotName,
  onPlayerChange,
  onEntryChange,
}: SortableLineupSlotProps) {
  const {
    attributes,
    isDragging,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: lineupItemId(entry) });
  const selectedValue = entry.substitute
    ? 'substitute'
    : entry.missingPlayer
      ? MISSING_PLAYER_VALUE
      : entry.playerId?.toString() ?? '';
  const usedByOtherSlot = new Set(
    lineup
      .filter((candidate) => candidate.slot !== entry.slot)
      .map((candidate) => candidate.playerId)
      .filter((id): id is number => id !== null),
  );

  return (
    <div
      className={`lineup-slot${isDragging ? ' is-dragging' : ''}`}
      data-lineup-slot={entry.slot}
      ref={setNodeRef}
      role="group"
      aria-label={`${slotName} lineup position`}
      style={{
        transform: CSS.Transform.toString(transform),
        transition: isDragging ? 'none' : transition,
      }}
    >
      <div className="slot-controls">
        <button
          {...attributes}
          {...listeners}
          aria-label={`Drag to reorder ${slotName}`}
          className="lineup-drag-handle"
          type="button"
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
        <span className="visually-hidden">{slotName} player</span>
        <select
          aria-label={`${slotName} player`}
          value={selectedValue}
          onChange={(event) => onPlayerChange(event, entry)}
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
          <span className="visually-hidden">{slotName} substitute name</span>
          <input
            aria-label={`${slotName} substitute name`}
            placeholder="Substitute name"
            value={entry.name}
            onChange={(event) => onEntryChange({ ...entry, name: event.target.value })}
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
}

function LineupEditor({ side, team, lineup, substituteAverage, onChange }: LineupEditorProps) {
  const sideName = side === 'home' ? 'Home' : 'Away';
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const orderedLineup = [...lineup].sort((a, b) => a.slot - b.slot);

  function updateEntry(slot: number, entry: LineupPlayer) {
    onChange(lineup.map((current) => current.slot === slot ? entry : current));
  }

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

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const fromIndex = orderedLineup.findIndex((entry) => lineupItemId(entry) === active.id);
    const toIndex = orderedLineup.findIndex((entry) => lineupItemId(entry) === over.id);
    if (fromIndex < 0 || toIndex < 0) return;

    onChange(arrayMove(orderedLineup, fromIndex, toIndex)
      .map((entry, index) => ({ ...entry, slot: index + 1 })));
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
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={orderedLineup.map(lineupItemId)}
          strategy={verticalListSortingStrategy}
        >
          <div className="lineup-slots">
            {orderedLineup.map((entry, index) => (
              <SortableLineupSlot
                key={lineupItemId(entry)}
                team={team}
                entry={entry}
                lineup={lineup}
                slotName={`${side === 'home' ? 'H' : 'V'}${index + 1}`}
                onPlayerChange={handlePlayerChange}
                onEntryChange={(updatedEntry) => updateEntry(entry.slot, updatedEntry)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <p className="helper-text">
        A substitute uses the highest average among selected players on either team
        (currently {substituteAverage.toFixed(1)}).
      </p>
      <p className="helper-text">
        A Missing Player automatically loses each game 10–0.
      </p>
    </section>
  );
}

export default LineupEditor;
