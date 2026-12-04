// Fixture: text in a plain module, in a listed area. The check does not see it (known limit).
export const groupNameTaken = 'That group name is already taken';

export function showNotice(element) {
  element.textContent = 'Your world is saved';
}
