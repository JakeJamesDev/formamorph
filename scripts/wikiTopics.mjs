// The wiki layout of long lookup pages, by page name: a task table on top, then one `##` section's headings sorted
// into topics. Names are heading text without markdown. buildWiki.mjs skips a name the docs lack, because a run can
// publish an older tag's docs, and it keeps a heading no topic lists below the topics.
export const TOPIC_PAGES = new Map([
  ['Scripts-Reference', {
    section: 'Writing Scripts',
    tasks: [
      ['Write my first script', ['Basic Syntax', 'Examples']],
      ["Change a stat's value or range", ['Writing to self', 'Writing to Other Stats']],
      ['See what the AI changed this turn', ['Reading This Turn']],
      ['Switch a trait', ['Traits']],
      ['Give, move or use an item', ['Items']],
      ['Move the player or an entity', ['Location', 'Entities']],
      ['React to the time of day', ['The Story Clock']],
      ['Ask or tell the player something', ['Player']],
      ['Work out why my change was lost', ['Code Beats the AI', 'Order of Effects']],
    ],
    topics: [
      ['Start Here', ['Basic Syntax', 'Order of Effects', 'Code Beats the AI', 'Examples']],
      ['Stat Scripts', ['Self', 'Stats', 'Accessing Other Stats', 'Stat Properties', 'Writing to self', 'Writing to Other Stats', 'Hiding and Showing a Stat', 'Reading This Turn']],
      ['Persona and Entities', ['Persona', 'Entities', 'Owner', 'Traits', 'Bodies', 'Diary']],
      ['Places and Things', ['Location', 'Discover', 'Items', 'Currencies', 'Effects', 'Skills', 'Weather', 'Media', 'Layers']],
      ['World Data', ['Placeholders', 'Dictionaries', 'World Options']],
      ['Story and Time', ['The Story Clock', 'Turn', 'Opening', 'Narration', 'Memory', 'Notes']],
      ['Player and Run', ['Player', 'Trait', 'Args']],
    ],
  }],
]);
