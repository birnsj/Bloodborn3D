# Prefab inheritance, Update Source and placement

Automated: `src/tests/prefabInheritance.test.js`.

## Child prefabs (schema 5)

A child stores only what differs from its parent. Override keys:

| Key | Meaning |
|-----|---------|
| `actor.<templateId>.<field>` | name, parentId, position, rotation, scale, visible, ... |
| `actor.<templateId>.component.<Type>.<field>` | one component field |
| `actor.<templateId>.component.<Type>` | component added (object) or removed (`null`) |
| `actorAdd.<templateId>` / `actorRemove.<templateId>` | part only the child has / parent part it drops |

Older children with a whole-list `actors` override load unchanged and convert when saved.

Check: open a child, rename one part, Save. Overrides lists one new row. **Reset** restores the parent's name.

## Update Source

Select an instance part, change it, press **Update Source**. The prefab file keeps its Health, Player,
Enemy, Weapon, sockets and parent; the prefab's own first-root position and rotation do not change.
On a child instance, the child is updated. Undo restores the level, not the saved prefab file.

## Placement and sync

A root authored with a rotation is placed with that rotation. **Apply Source** leaves a root part with a
recorded transform override where it is, and keeps each actor on its layer.

## Limits

- Editing one socket on a child stores the child's whole socket list.
- Saving a parent does not refresh placed instances of its children until **Apply Source** on them.
