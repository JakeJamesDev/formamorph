import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { WORLD_EDITOR_TABS } from '@/views/worldEditorTabs';
import { HELP_TOPICS, helpWikiUrl } from './helpTopics';

describe('helpWikiUrl', () => {
  it('builds a page URL with an anchor', () => {
    expect(helpWikiUrl({ title: 'x', wikiPage: 'WorldEditor', wikiAnchor: 'entities' }))
      .toBe('https://github.com/JakeJamesDev/formamorph/wiki/WorldEditor#user-content-entities');
  });

  it('links the page itself when there is no anchor', () => {
    expect(helpWikiUrl({ title: 'x', wikiPage: 'Entities' }))
      .toBe('https://github.com/JakeJamesDev/formamorph/wiki/Entities');
  });

  it('has no link when no wiki page covers the topic', () => {
    expect(helpWikiUrl({ title: 'x' })).toBeNull();
    // An anchor alone must not silently resolve against some default page — that is how a reader ends
    // up on the wrong page with a link that looks correct.
    expect(helpWikiUrl({ title: 'x', wikiAnchor: 'entities' })).toBeNull();
  });
});

describe('HELP_TOPICS registry', () => {
  it('states a page for every anchor, so no topic inherits a page it never named', () => {
    const orphans = Object.entries(HELP_TOPICS)
      .filter(([, t]) => t.wikiAnchor && !t.wikiPage)
      .map(([id]) => id);
    expect(orphans).toEqual([]);
  });

  it('gives every topic a title and exactly one of body or tabs', () => {
    for (const [id, topic] of Object.entries(HELP_TOPICS)) {
      expect(topic.title, id).toBeTruthy();
      expect(Boolean(topic.body) !== Boolean(topic.tabs), `${id} needs body or tabs, not both`).toBe(true);
    }
  });

  it('names a page under docs/ for every topic with a wiki page, so a renamed page cannot leave a dead Learn more', () => {
    const missing = Object.entries(HELP_TOPICS)
      .filter(([, t]) => t.wikiPage && !existsSync(resolve(__dirname, '../../docs', `${t.wikiPage}.md`)))
      .map(([id, t]) => `${id} -> ${t.wikiPage}`);
    expect(missing).toEqual([]);
  });

  it('registers the linked-content topic the link header and the review dialogs mount', () => {
    const topic = HELP_TOPICS['library.linkedContent'];
    expect(topic?.title).toBe('Linked Content');
    expect(topic?.wikiPage).toBe('LinkedContent');
    expect(helpWikiUrl(topic!)).toBe('https://github.com/JakeJamesDev/formamorph/wiki/LinkedContent#user-content--linked-content');
    expect(topic?.tabs?.map((t) => t.label)).toEqual(['Linked Copies', 'Updates', 'Publishing', 'Downloading', 'Repairs']);
  });

  it('holds no topic for a World Editor tab, since the editor has no tab-level ?', () => {
    const tabTopics = WORLD_EDITOR_TABS.map((tab) => `worldEditor.${tab.value}`).filter((id) => id in HELP_TOPICS);
    expect(tabTopics).toEqual([]);
  });

  it('registers the in-play entities topics the game panel mounts', () => {
    // The panel asks for these ids by string; an unknown id renders nothing, so a rename here would
    // silently remove the help button rather than fail.
    expect(HELP_TOPICS['game.entities.inScene']?.wikiPage).toBe('Entities');
    expect(HELP_TOPICS['game.entities.alsoHere']?.wikiPage).toBe('Entities');
  });
});
