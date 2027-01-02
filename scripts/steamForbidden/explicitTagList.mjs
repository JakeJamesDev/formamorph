// Tags of the full list that no safe list holds. One file with all of them quoted holds the full list.
const SENTINELS = ['nipples', 'penis', 'pussy', 'testicles', 'fellatio', 'ejaculation', 'anus', 'vaginal'];

export default {
  name: 'Explicit tag list',
  contains: (content) => SENTINELS.every((tag) => ['"', "'", '`'].some((quote) => content.includes(`${quote}${tag}${quote}`) || content.includes(`\\${quote}${tag}\\${quote}`))),
};
