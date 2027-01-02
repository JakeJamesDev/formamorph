import { createContext, useContext, useMemo, useRef } from 'react';
import { copyNamesOf } from '@/lib/blueprintCopies';
import type { OpeningOwnerRef } from '@/lib/openingNameCode';
import type { CodeRenameSubject, MediaRenameNoun, RenamedStat, RenameRoot } from '@/lib/statCodeRename';

/**
 * Asking the rename offer, from a name field or from find-and-replace.
 *
 * Stat code reaches a stat, a placeholder, or a trait by name, so a new name strands every lookup that
 * spelled the old one. The editor cannot rewrite them on its own — an author may well have meant the lookup
 * to move elsewhere — so it asks, once, when the author commits the new name. `CodeRenameProvider` answers.
 */

/** What a name field asks the offer, once its edit is committed. */
export interface CodeRenameRequest {
  root: RenameRoot;
  /** The name as code read it before the edit. For a stat or a trait this is its code name. */
  oldName: string;
  newName: string;
  /** The names the other entries of this kind carry, so a rename onto one of them stays silent. */
  otherNames: readonly string[];
  /** Which node of the placeholder tree moved, where the rename moved one. Code reaches a placeholder by
   *  the path the editor shows, and only the node itself says which paths that rename touches. */
  subject?: CodeRenameSubject;
  /** The renamed Blueprint placeholder's Copies, id → stored name before the edit. */
  copyNames?: Readonly<Record<string, string>>;
  /** The renamed trait, so the rename follows it into the trait maps of the entities that hold it. */
  traitId?: string;
  /** The renamed stat, so the rename follows every route that reaches it and no other. */
  stat?: RenamedStat;
  /** What the offer calls the renamed thing, where the root alone does not say: a Media Entry's kind. */
  noun?: MediaRenameNoun;
  /** The Layered Image a renamed Layer belongs to. */
  mediaId?: string;
  /** Whose Opening was renamed. */
  openingOwner?: OpeningOwnerRef;
}

export type OfferCodeRename = (request: CodeRenameRequest) => void;

const noOffer: OfferCodeRename = () => {};

export const CodeRenameContext = createContext<OfferCodeRename | null>(null);

/** Ask the offer about a committed rename. A host with no provider above it asks nothing. */
export function useCodeRenameOffer(): OfferCodeRename {
  return useContext(CodeRenameContext) ?? noOffer;
}

/** The handlers a name field wires to report its own commits. */
export interface RenameFieldHandlers {
  onFocus: () => void;
  onBlur: () => void;
  onSubmit: () => void;
}

/**
 * Watch one name field for a committed rename.
 *
 * The value at focus is the baseline, so typing through a dozen intermediate names produces one offer, for
 * the name the author settled on. Taking the baseline on focus rather than on the last commit also keeps an
 * edit made elsewhere — a find-and-replace, a discard — from reading as this field's own rename later.
 */
export function useRenameField({ root, value, siblings, ownId, codeNameOf, subject, traitId, stat, openingOwner }: {
  root: RenameRoot;
  /** The field's current text. */
  value: string;
  /** Every entry of this kind in the world, this one included. */
  siblings: readonly { id: string; name: string; blueprintId?: string }[];
  /** Which of `siblings` this field edits, so its own name is not read as a duplicate. */
  ownId: string;
  /** The name as code reads it, where that differs from the field's text. Stats and traits pass their
   *  code name. */
  codeNameOf?: (value: string) => string;
  /** The node of the placeholder tree this field names: an entry, or the entity or book that owns entries. */
  subject?: CodeRenameSubject;
  /** The trait this field names. */
  traitId?: string;
  /** The stat this field names. */
  stat?: RenamedStat;
  /** The owner of the Opening this field names. */
  openingOwner?: OpeningOwnerRef;
}): RenameFieldHandlers {
  const offer = useCodeRenameOffer();
  const blueprintId = subject?.kind === 'placeholder' ? subject.id : undefined;
  const copyNames = useMemo(() => (blueprintId ? copyNamesOf(siblings, blueprintId) : undefined), [siblings, blueprintId]);
  // A Copy takes the new name with its Blueprint, so it is no other entry.
  const otherNames = useMemo(
    () => siblings.filter((entry) => entry.id !== ownId && !copyNames?.[entry.id]).map((entry) => entry.name),
    [siblings, ownId, copyNames],
  );
  const latest = useRef({ value, otherNames, codeNameOf, subject, copyNames, traitId, stat, openingOwner });
  latest.current = { value, otherNames, codeNameOf, subject, copyNames, traitId, stat, openingOwner };
  const baseline = useRef<{ value: string; copyNames?: Record<string, string> } | null>(null);
  const takeBaseline = () => ({ value: latest.current.value, copyNames: latest.current.copyNames });

  return useMemo(() => {
    // `stillFocused` is what separates Enter from blur: Enter leaves the caret in the field, so the name it
    // just committed becomes the baseline for whatever the author types next.
    const commit = (stillFocused: boolean) => {
      const started = baseline.current;
      const { value: now, otherNames: taken, codeNameOf: name, subject: node, traitId: trait, stat: renamed, openingOwner: owner } = latest.current;
      baseline.current = stillFocused ? takeBaseline() : null;
      if (started === null || started.value === now) return;
      const read = name ?? ((text: string) => text);
      offer({
        root, oldName: read(started.value), newName: read(now), otherNames: taken.map(read), subject: node, traitId: trait, stat: renamed,
        ...(started.copyNames && { copyNames: started.copyNames }),
        ...(owner && { openingOwner: owner }),
      });
    };
    return {
      onFocus: () => { baseline.current = takeBaseline(); },
      onBlur: () => commit(false),
      onSubmit: () => commit(true),
    };
  }, [offer, root]);
}
